// src/routes/slot.routes.js
const router = require('express').Router();
const { body, param, query } = require('express-validator');
const SlotController = require('../controllers/slot.controller');
const { authenticate } = require('../middleware/authenticate');
const { checkActive }  = require('../middleware/checkActive');
const { validate }     = require('../middleware/validate');

// PUBLIC — get available slots for a business (used on booking page)
// GET /api/v1/slots/:businessId/available?date=YYYY-MM-DD
router.get('/:businessId/available', [
  param('businessId').isUUID(),
  query('date').optional().isISO8601(),
], validate, SlotController.getAvailableSlots);

// ── Protected (vendor) ──────────────────────────────────────
router.use(authenticate, checkActive);

// GET /api/v1/slots  — list all my slots
router.get('/', SlotController.getMySlots);

// POST /api/v1/slots  — create single or bulk slots
router.post('/', [
  body('slots').isArray({ min: 1 }),
  body('slots.*.slot_datetime').isISO8601(),
  body('slots.*.duration_mins').optional().isInt({ min: 15, max: 240 }),
], validate, SlotController.createSlots);

// DELETE /api/v1/slots/:id
router.delete('/:id', [
  param('id').isUUID(),
], validate, SlotController.deleteSlot);

// PATCH /api/v1/slots/:id/block
router.patch('/:id/block', [
  param('id').isUUID(),
], validate, SlotController.toggleBlock);

module.exports = router;
