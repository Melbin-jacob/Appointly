// src/utils/smsGate.js
// Single place that decides whether SMS is sent for a given business.
// SMS is OFF by default. An Appointly admin must manually flip the flag.
// Email notifications always fire regardless.

const { vendorsDB } = require('../config/supabase');
const SMSService    = require('../services/sms.service');
const logger        = require('../utils/logger');

/**
 * Cache enabled business IDs for 5 minutes to avoid a DB hit on every booking.
 * Small enough businesses that a Map is fine.
 */
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map(); // businessId → { enabled: bool, expiresAt: number }

async function isSmsEnabled(businessId) {
  const now     = Date.now();
  const cached  = cache.get(businessId);

  if (cached && cached.expiresAt > now) return cached.enabled;

  try {
    const { data } = await vendorsDB()
      .from('businesses')
      .select('sms_enabled')
      .eq('id', businessId)
      .single();

    const enabled = data?.sms_enabled === true;
    cache.set(businessId, { enabled, expiresAt: now + CACHE_TTL_MS });
    return enabled;
  } catch {
    return false; // safe default — never send on error
  }
}

/** Evict cache entry (call after admin toggles SMS for a business) */
function invalidateCache(businessId) {
  cache.delete(businessId);
}

/**
 * Gated SMS send — wraps every SMS call.
 * Logs a clear message when SMS is skipped so it's easy to audit.
 */
async function sendIfEnabled(businessId, smsFn, label) {
  const enabled = await isSmsEnabled(businessId);
  if (!enabled) {
    logger.info(`[SMS GATED] ${label} — SMS not enabled for business ${businessId}`);
    return null;
  }
  try {
    return await smsFn();
  } catch (err) {
    logger.error(`[SMS ERROR] ${label}: ${err.message}`);
    return null;
  }
}

module.exports = { isSmsEnabled, invalidateCache, sendIfEnabled };
