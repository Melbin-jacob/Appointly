// src/middleware/checkActive.js
// Blocks vendors whose subscription has lapsed

const checkActive = (req, res, next) => {
  const { subscription_status, trial_ends_at } = req.business;

  // Check trial expiry
  if (subscription_status === 'trialing') {
    const trialEnd = new Date(trial_ends_at);
    if (trialEnd < new Date()) {
      return res.status(402).json({
        error: 'Your free trial has ended. Please add a payment method to continue.',
        code:  'TRIAL_EXPIRED',
      });
    }
  }

  // Check subscription status
  if (subscription_status === 'restricted' || subscription_status === 'canceled') {
    return res.status(402).json({
      error: 'Your account is restricted. Please update your billing details.',
      code:  'PAYMENT_REQUIRED',
    });
  }

  next();
};

module.exports = { checkActive };
