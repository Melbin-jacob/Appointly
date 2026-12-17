// src/services/notification.service.js
const { Expo } = require('expo-server-sdk');
const { vendorsDB, customersDB } = require('../config/supabase');
const logger = require('../utils/logger');
const { format, parseISO } = require('date-fns');

const expo = new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN });

// ── Core push sender ──────────────────────────────────────────
async function sendPushNotifications(messages) {
  const chunks = expo.chunkPushNotifications(messages);
  const tickets = [];

  for (const chunk of chunks) {
    try {
      const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
      tickets.push(...ticketChunk);
    } catch (err) {
      logger.error('Push send error:', err);
    }
  }
  return tickets;
}

// ── Get all push tokens for a business ───────────────────────
async function getTokensForBusiness(businessId) {
  const { data, error } = await vendorsDB()
    .from('push_tokens')
    .select('expo_token')
    .eq('business_id', businessId);

  if (error) {
    logger.error('Failed to fetch push tokens:', error);
    return [];
  }
  return data.map((r) => r.expo_token).filter(Expo.isExpoPushToken);
}

// ── Save notification to DB ───────────────────────────────────
async function saveNotification(businessId, appointmentId, title, body) {
  const { error } = await vendorsDB()
    .from('notifications')
    .insert({ business_id: businessId, appointment_id: appointmentId, title, body });

  if (error) logger.error('Failed to save notification:', error);
}

// ── NEW BOOKING notification ──────────────────────────────────
async function notifyNewBooking(businessId, appointment, customer, slot) {
  try {
    const tokens  = await getTokensForBusiness(businessId);
    if (!tokens.length) return;

    const dateStr = format(parseISO(slot.slot_datetime), 'EEE d MMM · h:mm a');
    const title   = '📅 New Booking Request';
    const body    = `${customer.name} wants ${dateStr}`;

    const messages = tokens.map((token) => ({
      to:    token,
      sound: 'default',
      title,
      body,
      data: {
        type:           'new_booking',
        appointment_id: appointment.id,
        business_id:    businessId,
      },
      badge: 1,
      priority: 'high',
      channelId: 'default',
    }));

    const tickets = await sendPushNotifications(messages);
    await saveNotification(businessId, appointment.id, title, body);

    logger.info(`Push sent for appointment ${appointment.id} — ${tickets.length} devices`);
    return tickets;
  } catch (err) {
    logger.error('notifyNewBooking error:', err);
  }
}

// ── REMINDER notification (can be scheduled via cron) ─────────
async function notifyUpcomingAppointment(businessId, appointment, customer, slot) {
  try {
    const tokens = await getTokensForBusiness(businessId);
    if (!tokens.length) return;

    const timeStr = format(parseISO(slot.slot_datetime), 'h:mm a');
    const title   = '⏰ Upcoming Appointment';
    const body    = `${customer.name} at ${timeStr} — in 1 hour`;

    const messages = tokens.map((token) => ({
      to: token, sound: 'default', title, body,
      data: { type: 'reminder', appointment_id: appointment.id },
      priority: 'normal',
      channelId: 'default',
    }));

    await sendPushNotifications(messages);
    await saveNotification(businessId, appointment.id, title, body);
  } catch (err) {
    logger.error('notifyUpcomingAppointment error:', err);
  }
}

// ── TRIAL EXPIRY warning ──────────────────────────────────────
async function notifyTrialExpiring(businessId, daysLeft) {
  try {
    const tokens = await getTokensForBusiness(businessId);
    if (!tokens.length) return;

    const title = daysLeft === 0 ? '🔴 Trial expired' : `⚠️ Trial ends in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`;
    const body  = daysLeft === 0
      ? 'Add a payment method to keep accepting bookings'
      : 'Add your payment method to continue uninterrupted';

    const messages = tokens.map((token) => ({
      to: token, sound: 'default', title, body,
      data: { type: 'trial_warning', screen: 'Billing' },
      priority: 'high',
      channelId: 'default',
    }));

    await sendPushNotifications(messages);
    await saveNotification(businessId, null, title, body);
  } catch (err) {
    logger.error('notifyTrialExpiring error:', err);
  }
}

// ── Clean up invalid tokens from DB ──────────────────────────
async function pruneInvalidTokens(tickets, tokenMap) {
  const toDelete = [];
  tickets.forEach((ticket, i) => {
    if (ticket.status === 'error') {
      const details = ticket.details || {};
      if (details.error === 'DeviceNotRegistered') {
        toDelete.push(tokenMap[i]);
      }
    }
  });

  if (toDelete.length) {
    await vendorsDB()
      .from('push_tokens')
      .delete()
      .in('expo_token', toDelete);
    logger.info(`Pruned ${toDelete.length} invalid push tokens`);
  }
}

module.exports = {
  notifyNewBooking,
  notifyUpcomingAppointment,
  notifyTrialExpiring,
  sendPushNotifications,
};
