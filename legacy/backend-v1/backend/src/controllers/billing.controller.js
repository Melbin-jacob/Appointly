// src/controllers/billing.controller.js
const stripe  = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { vendorsDB } = require('../config/supabase');
const EmailService  = require('../services/email.service');
const NotificationService = require('../services/notification.service');
const logger = require('../utils/logger');

const BillingController = {

  // GET /billing/status
  async getStatus(req, res, next) {
    try {
      const { data: sub } = await vendorsDB()
        .from('subscriptions')
        .select('*')
        .eq('business_id', req.business.id)
        .single();

      return res.json({
        subscription_status: req.business.subscription_status,
        trial_ends_at:       req.business.trial_ends_at,
        subscription:        sub || null,
      });
    } catch (err) { next(err); }
  },

  // POST /billing/setup-intent
  // Returns a Stripe SetupIntent client_secret so the frontend can collect card details
  async createSetupIntent(req, res, next) {
    try {
      let stripeCustomerId = req.business.stripe_customer_id;

      // Create Stripe customer on first call
      if (!stripeCustomerId) {
        const customer = await stripe.customers.create({
          email:    req.user.email,
          name:     req.business.business_name,
          metadata: { business_id: req.business.id },
        });
        stripeCustomerId = customer.id;

        await vendorsDB()
          .from('businesses')
          .update({ stripe_customer_id: stripeCustomerId })
          .eq('id', req.business.id);
      }

      const setupIntent = await stripe.setupIntents.create({
        customer:              stripeCustomerId,
        payment_method_types:  ['card'],
        usage:                 'off_session',
        metadata: { business_id: req.business.id },
      });

      return res.json({ client_secret: setupIntent.client_secret });
    } catch (err) { next(err); }
  },

  // POST /billing/subscribe
  async subscribe(req, res, next) {
    try {
      const { payment_method_id } = req.body;
      const stripeCustomerId = req.business.stripe_customer_id;

      if (!stripeCustomerId) {
        return res.status(400).json({ error: 'Please create a setup intent first' });
      }

      // Attach payment method to customer
      await stripe.paymentMethods.attach(payment_method_id, { customer: stripeCustomerId });
      await stripe.customers.update(stripeCustomerId, {
        invoice_settings: { default_payment_method: payment_method_id },
      });

      // Check for existing subscription
      const { data: existingSub } = await vendorsDB()
        .from('subscriptions')
        .select('stripe_subscription_id')
        .eq('business_id', req.business.id)
        .single();

      let subscription;
      if (existingSub?.stripe_subscription_id) {
        // Resume existing subscription
        subscription = await stripe.subscriptions.update(existingSub.stripe_subscription_id, {
          default_payment_method: payment_method_id,
          cancel_at_period_end:   false,
        });
      } else {
        // Create new subscription
        subscription = await stripe.subscriptions.create({
          customer:       stripeCustomerId,
          items:          [{ price: process.env.STRIPE_PRICE_ID }],
          default_payment_method: payment_method_id,
          // Trial already handled — start billing immediately if trial expired
          trial_end:      req.business.subscription_status === 'trialing'
            ? Math.floor(new Date(req.business.trial_ends_at).getTime() / 1000)
            : undefined,
          metadata: { business_id: req.business.id },
        });
      }

      // Save subscription to DB
      await vendorsDB()
        .from('subscriptions')
        .upsert({
          business_id:             req.business.id,
          stripe_subscription_id:  subscription.id,
          stripe_payment_method_id: payment_method_id,
          plan_status:             subscription.status,
          current_period_start:    new Date(subscription.current_period_start * 1000).toISOString(),
          current_period_end:      new Date(subscription.current_period_end   * 1000).toISOString(),
        }, { onConflict: 'business_id' });

      // Update business status
      await vendorsDB()
        .from('businesses')
        .update({ subscription_status: subscription.status === 'trialing' ? 'trialing' : 'active' })
        .eq('id', req.business.id);

      logger.info(`Subscription created for business ${req.business.id}: ${subscription.id}`);
      return res.json({ message: 'Subscription active', status: subscription.status });
    } catch (err) { next(err); }
  },

  // DELETE /billing/cancel
  async cancelSubscription(req, res, next) {
    try {
      const { data: sub } = await vendorsDB()
        .from('subscriptions')
        .select('stripe_subscription_id')
        .eq('business_id', req.business.id)
        .single();

      if (!sub?.stripe_subscription_id) {
        return res.status(404).json({ error: 'No active subscription found' });
      }

      // Cancel at end of billing period
      await stripe.subscriptions.update(sub.stripe_subscription_id, {
        cancel_at_period_end: true,
      });

      await vendorsDB()
        .from('subscriptions')
        .update({ plan_status: 'canceled' })
        .eq('business_id', req.business.id);

      await vendorsDB()
        .from('businesses')
        .update({ subscription_status: 'canceled' })
        .eq('id', req.business.id);

      logger.info(`Subscription cancelled for business ${req.business.id}`);
      return res.json({ message: 'Subscription will cancel at period end' });
    } catch (err) { next(err); }
  },

  // POST /billing/webhook  — Stripe events
  async handleWebhook(req, res) {
    const sig = req.headers['stripe-signature'];
    let event;

    try {
      event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      logger.error('Stripe webhook signature failed:', err.message);
      return res.status(400).json({ error: `Webhook error: ${err.message}` });
    }

    logger.info(`Stripe webhook: ${event.type}`);

    try {
      switch (event.type) {

        // ── Payment succeeded ───────────────────────────────
        case 'invoice.payment_succeeded': {
          const invoice    = event.data.object;
          const customerId = invoice.customer;
          await updateBusinessStatusByStripeId(customerId, 'active');
          logger.info(`Payment succeeded for customer ${customerId}`);
          break;
        }

        // ── Payment failed ─────────────────────────────────
        case 'invoice.payment_failed': {
          const invoice    = event.data.object;
          const customerId = invoice.customer;
          const business   = await getBusinessByStripeId(customerId);
          if (business) {
            await updateBusinessStatus(business.id, 'past_due');
            // Send email warning
            await EmailService.sendTrialExpiryWarning({
              ownerEmail:   business.email,
              businessName: business.business_name,
              daysLeft:     0,
            });
            await NotificationService.notifyTrialExpiring(business.id, 0);
          }
          break;
        }

        // ── Subscription deleted / ended ───────────────────
        case 'customer.subscription.deleted': {
          const sub        = event.data.object;
          const customerId = sub.customer;
          await updateBusinessStatusByStripeId(customerId, 'restricted');
          break;
        }

        // ── Subscription updated ───────────────────────────
        case 'customer.subscription.updated': {
          const sub        = event.data.object;
          const customerId = sub.customer;
          const newStatus  = sub.status === 'active' ? 'active'
            : sub.status === 'past_due' ? 'past_due'
            : sub.status === 'canceled' ? 'canceled'
            : sub.status;
          await updateBusinessStatusByStripeId(customerId, newStatus);

          // Update subscription dates
          const business = await getBusinessByStripeId(customerId);
          if (business) {
            await vendorsDB()
              .from('subscriptions')
              .update({
                plan_status:          newStatus,
                current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
                current_period_end:   new Date(sub.current_period_end   * 1000).toISOString(),
              })
              .eq('business_id', business.id);
          }
          break;
        }

        // ── Trial ending soon (Stripe fires 3 days before) ─
        case 'customer.subscription.trial_will_end': {
          const sub        = event.data.object;
          const customerId = sub.customer;
          const business   = await getBusinessByStripeId(customerId);
          if (business) {
            const daysLeft = Math.ceil((sub.trial_end - Date.now() / 1000) / 86400);
            await EmailService.sendTrialExpiryWarning({
              ownerEmail:   business.email,
              businessName: business.business_name,
              daysLeft,
            });
            await NotificationService.notifyTrialExpiring(business.id, daysLeft);
          }
          break;
        }

        default:
          logger.info(`Unhandled Stripe event: ${event.type}`);
      }
    } catch (err) {
      logger.error(`Webhook handler error for ${event.type}:`, err);
    }

    return res.json({ received: true });
  },
};

// ── Helpers ───────────────────────────────────────────────────
async function getBusinessByStripeId(stripeCustomerId) {
  const { data } = await vendorsDB()
    .from('businesses')
    .select('id, email, business_name')
    .eq('stripe_customer_id', stripeCustomerId)
    .single();
  return data;
}

async function updateBusinessStatusByStripeId(stripeCustomerId, status) {
  const business = await getBusinessByStripeId(stripeCustomerId);
  if (business) await updateBusinessStatus(business.id, status);
}

async function updateBusinessStatus(businessId, status) {
  await vendorsDB()
    .from('businesses')
    .update({ subscription_status: status })
    .eq('id', businessId);
  logger.info(`Business ${businessId} status → ${status}`);
}

module.exports = BillingController;
