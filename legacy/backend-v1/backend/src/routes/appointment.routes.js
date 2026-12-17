// src/routes/appointment.routes.js
const router = require('express').Router();
const { body, param } = require('express-validator');
const AppointmentController = require('../controllers/appointment.controller');
const { authenticate }      = require('../middleware/authenticate');
const { checkActive }       = require('../middleware/checkActive');
const { bookingRateLimiter } = require('../middleware/rateLimiter');
const { validate }          = require('../middleware/validate');

// PUBLIC — customer books appointment (rate limited)
// POST /api/v1/appointments
router.post('/', bookingRateLimiter, [
  body('business_id').isUUID(),
  body('slot_id').isUUID(),
  body('name').trim().notEmpty().isLength({ max: 100 }),
  body('phone').isMobilePhone(),
  body('email').isEmail().normalizeEmail(),
  body('note').optional().trim().isLength({ max: 500 }),
], validate, AppointmentController.createAppointment);

// ── Protected (vendor) ──────────────────────────────────────
router.use(authenticate, checkActive);

// GET /api/v1/appointments — list my appointments
router.get('/', AppointmentController.getMyAppointments);

// GET /api/v1/appointments/:id
router.get('/:id', [
  param('id').isUUID(),
], validate, AppointmentController.getAppointment);

// PATCH /api/v1/appointments/:id/accept
router.patch('/:id/accept', [
  param('id').isUUID(),
  body('owner_note').optional().trim().isLength({ max: 500 }),
], validate, AppointmentController.acceptAppointment);

// PATCH /api/v1/appointments/:id/decline
router.patch('/:id/decline', [
  param('id').isUUID(),
  body('owner_note').optional().trim().isLength({ max: 500 }),
], validate, AppointmentController.declineAppointment);

module.exports = router;
