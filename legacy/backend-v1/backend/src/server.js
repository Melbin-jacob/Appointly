// ============================================================
// Appointly API Server
// ============================================================
require('dotenv').config();
const express  = require('express');
const helmet   = require('helmet');
const cors     = require('cors');
const morgan   = require('morgan');
const { globalRateLimiter } = require('./middleware/rateLimiter');
const { errorHandler }      = require('./middleware/errorHandler');
const logger                = require('./utils/logger');
const routes                = require('./routes');

const app  = express();
const PORT = process.env.PORT || 4000;
const API  = `/api/${process.env.API_VERSION || 'v1'}`;

// ── Security Middleware ──────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: [
    process.env.WEB_BASE_URL,
    'http://localhost:3000',  // Next.js dev
    'exp://',                  // Expo dev
  ],
  credentials: true,
}));

// ── Stripe webhook needs raw body BEFORE json parser ────────
app.use(`${API}/billing/webhook`, express.raw({ type: 'application/json' }));

// ── General Middleware ───────────────────────────────────────
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));
app.use(globalRateLimiter);

// ── Health Check ─────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// ── API Routes ───────────────────────────────────────────────
app.use(API, routes);

// ── 404 Handler ──────────────────────────────────────────────
app.use('*', (_, res) => res.status(404).json({ error: 'Route not found' }));

// ── Global Error Handler ─────────────────────────────────────
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  logger.info(`🚀 Appointly API running on port ${PORT} [${process.env.NODE_ENV}]`);
});

module.exports = app; // for testing
