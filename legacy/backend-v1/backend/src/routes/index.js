// src/routes/index.js
const router = require('express').Router();

router.use('/auth',          require('./auth.routes'));
router.use('/businesses',    require('./business.routes'));
router.use('/slots',         require('./slot.routes'));
router.use('/appointments',  require('./appointment.routes'));
router.use('/billing',       require('./billing.routes'));
router.use('/notifications', require('./notification.routes'));

module.exports = router;
