// src/routes/business.routes.js
const router = require('express').Router();
const { body } = require('express-validator');
const BusinessController = require('../controllers/business.controller');
const { authenticate }   = require('../middleware/authenticate');
const { checkActive }    = require('../middleware/checkActive');
const { validate }       = require('../middleware/validate');
const { uploadLogo }     = require('../middleware/upload');

// PUBLIC — customer-facing profile by slug
// GET /api/v1/businesses/:slug/public
router.get('/:slug/public', BusinessController.getPublicProfile);

// ── Protected routes (vendor must be logged in) ──────────────
router.use(authenticate, checkActive);

// GET /api/v1/businesses/me
router.get('/me', BusinessController.getMyBusiness);

// PUT /api/v1/businesses/me
router.put('/me', [
  body('business_name').optional().trim().notEmpty(),
  body('address').optional().trim().notEmpty(),
  body('phone').optional().isMobilePhone(),
  body('description').optional().trim(),
  body('show_pricing_tab').optional().isBoolean(),
  body('pricing_info').optional().trim(),
  body('google_maps_link').optional().isURL(),
], validate, BusinessController.updateBusiness);

// POST /api/v1/businesses/me/logo
router.post('/me/logo', uploadLogo, BusinessController.uploadLogo);

module.exports = router;
