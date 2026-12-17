// src/routes/billing.routes.js
const router = require('express').Router();
const { body } = require('express-validator');
const BillingController = require('../controllers/billing.controller');
const { authenticate }  = require('../middleware/authenticate');
const { validate }      = require('../middleware/validate');

// Stripe webhook (raw body, no auth)
// POST /api/v1/billing/webhook
router.post('/webhook', BillingController.handleWebhook);

// ── Protected ───────────────────────────────────────────────
router.use(authenticate);

// GET /api/v1/billing/status
router.get('/status', BillingController.getStatus);

// POST /api/v1/billing/setup-intent  — get client secret to save card
router.post('/setup-intent', BillingController.createSetupIntent);

// POST /api/v1/billing/subscribe  — start paid subscription after card saved
router.post('/subscribe', [
  body('payment_method_id').notEmpty(),
], validate, BillingController.subscribe);

// DELETE /api/v1/billing/cancel
router.delete('/cancel', BillingController.cancelSubscription);

module.exports = router;
