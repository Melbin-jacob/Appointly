// src/routes/notification.routes.js
const router = require('express').Router();
const { body, param } = require('express-validator');
const NotificationController = require('../controllers/notification.controller');
const { authenticate } = require('../middleware/authenticate');
const { validate }     = require('../middleware/validate');

router.use(authenticate);

// GET /api/v1/notifications
router.get('/', NotificationController.getMyNotifications);

// PATCH /api/v1/notifications/:id/read
router.patch('/:id/read', [
  param('id').isUUID(),
], validate, NotificationController.markRead);

// PATCH /api/v1/notifications/read-all
router.patch('/read-all', NotificationController.markAllRead);

// POST /api/v1/notifications/register-token
router.post('/register-token', [
  body('expo_token').notEmpty(),
  body('device_type').optional().isIn(['mobile', 'tablet']),
], validate, NotificationController.registerPushToken);

module.exports = router;
