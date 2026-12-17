// src/routes/auth.routes.js
const router = require('express').Router();
const { body } = require('express-validator');
const AuthController = require('../controllers/auth.controller');
const { validate }   = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');

// POST /api/v1/auth/register
router.post('/register', [
  body('username').trim().isLength({ min: 3, max: 30 }).matches(/^[a-zA-Z0-9_]+$/),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[A-Z])(?=.*\d)/),
  body('business_name').trim().notEmpty(),
  body('address').trim().notEmpty(),
], validate, AuthController.register);

// POST /api/v1/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], validate, AuthController.login);

// POST /api/v1/auth/logout
router.post('/logout', authenticate, AuthController.logout);

// POST /api/v1/auth/refresh
router.post('/refresh', AuthController.refreshToken);

// POST /api/v1/auth/forgot-password
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail(),
], validate, AuthController.forgotPassword);

// POST /api/v1/auth/reset-password
router.post('/reset-password', [
  body('token').notEmpty(),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[A-Z])(?=.*\d)/),
], validate, AuthController.resetPassword);

module.exports = router;
