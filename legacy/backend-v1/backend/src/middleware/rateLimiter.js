// src/middleware/rateLimiter.js
const rateLimit = require('express-rate-limit');

// Global API limiter
const globalRateLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      parseInt(process.env.RATE_LIMIT_MAX) || 100,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Too many requests, please try again later.' },
});

// Strict limiter for public booking form (prevent spam)
const bookingRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max:      10,              // 10 booking attempts per IP per 15 min
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Too many booking attempts. Please wait before trying again.' },
});

// Auth limiter (prevent brute force)
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      20,
  message: { error: 'Too many auth attempts. Please try again in 15 minutes.' },
});

module.exports = { globalRateLimiter, bookingRateLimiter, authRateLimiter };
