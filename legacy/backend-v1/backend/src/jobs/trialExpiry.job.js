// src/jobs/trialExpiry.job.js
// Run this daily via a cron service (e.g. Railway cron, GitHub Actions, or node-cron)
// Example: schedule at 08:00 UTC daily

const { vendorsDB } = require('../config/supabase');
const EmailService  = require('../services/email.service');
const NotificationService = require('../services/notification.service');
const logger = require('../utils/logger');

async function checkTrialExpiries() {
  logger.info('Running trial expiry check...');

  const now = new Date();

  // Get all trialing businesses
  const { data: businesses, error } = await vendorsDB()
    .from('businesses')
    .select('id, email, business_name, trial_ends_at, subscription_status')
    .eq('subscription_status', 'trialing');

  if (error) {
    logger.error('Failed to fetch trialing businesses:', error);
    return;
  }

  for (const biz of businesses) {
    const trialEnd  = new Date(biz.trial_ends_at);
    const msLeft    = trialEnd.getTime() - now.getTime();
    const daysLeft  = Math.ceil(msLeft / 86400000);

    // Trial just expired
    if (daysLeft <= 0) {
      logger.info(`Trial expired: ${biz.business_name} (${biz.id})`);
      await vendorsDB()
        .from('businesses')
        .update({ subscription_status: 'restricted' })
        .eq('id', biz.id);

      await EmailService.sendTrialExpiryWarning({ ownerEmail: biz.email, businessName: biz.business_name, daysLeft: 0 });
      await NotificationService.notifyTrialExpiring(biz.id, 0);
      continue;
    }

    // Warn at 7 days, 3 days, 1 day
    if ([7, 3, 1].includes(daysLeft)) {
      logger.info(`Trial warning (${daysLeft}d left): ${biz.business_name}`);
      await EmailService.sendTrialExpiryWarning({ ownerEmail: biz.email, businessName: biz.business_name, daysLeft });
      await NotificationService.notifyTrialExpiring(biz.id, daysLeft);
    }
  }

  logger.info(`Trial check complete. Processed ${businesses.length} businesses.`);
}

// Allow running directly: node src/jobs/trialExpiry.job.js
if (require.main === module) {
  require('dotenv').config();
  checkTrialExpiries()
    .then(() => process.exit(0))
    .catch((err) => { logger.error(err); process.exit(1); });
}

module.exports = { checkTrialExpiries };
