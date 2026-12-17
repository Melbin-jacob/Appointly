// src/services/email.service.js
// All customer-facing emails via Resend
// EMAIL is always sent — no feature flags, no opt-in required

const { Resend } = require('resend');
const { format, parseISO } = require('date-fns');
const logger = require('../utils/logger');

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM   = process.env.EMAIL_FROM || 'noreply@appointly.com';

// ── Shared HTML wrapper ───────────────────────────────────────
function wrapEmail(content, previewText = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>Appointly</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap');
    *{box-sizing:border-box;margin:0;padding:0;}
    body{background:#F7F5F0;font-family:'DM Sans',-apple-system,sans-serif;color:#0A0A0F;-webkit-font-smoothing:antialiased;}
    a{color:inherit;}
    .wrapper{max-width:560px;margin:0 auto;padding:32px 16px;}
    .card{background:#fff;border-radius:20px;padding:40px;border:1px solid #EDE9E0;box-shadow:0 4px 24px rgba(0,0,0,0.06);}
    .logo-wrap{text-align:center;margin-bottom:32px;}
    .logo{display:inline-flex;align-items:center;gap:8px;text-decoration:none;}
    .logo-icon{width:36px;height:36px;background:#0A0A0F;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;}
    .logo-text{font-family:Georgia,serif;font-size:20px;font-weight:700;color:#0A0A0F;letter-spacing:-0.3px;}
    .divider{height:1px;background:#EDE9E0;margin:28px 0;}
    .detail-row{display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid #F7F5F0;}
    .detail-icon{width:32px;height:32px;border-radius:8px;background:#C9A84C1A;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:14px;}
    .detail-label{font-size:11px;color:#8585A0;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:2px;}
    .detail-value{font-size:15px;font-weight:600;color:#0A0A0F;}
    .btn-primary{display:inline-block;background:#C9A84C;color:#0A0A0F;font-weight:600;font-size:15px;padding:14px 32px;border-radius:12px;text-decoration:none;margin-top:8px;}
    .note-box{background:#F7F5F0;border-left:3px solid #C9A84C;border-radius:0 10px 10px 0;padding:12px 16px;margin:20px 0;}
    .footer{text-align:center;margin-top:24px;font-size:12px;color:#8585A0;line-height:1.6;}
    .footer a{color:#C9A84C;text-decoration:none;}
    .status-badge{display:inline-block;padding:4px 12px;border-radius:100px;font-size:12px;font-weight:600;}
    .badge-success{background:#4A9E7A1A;color:#4A9E7A;border:1px solid #4A9E7A33;}
    .badge-pending{background:#C9A84C1A;color:#9B7A2F;border:1px solid #C9A84C33;}
    .badge-error{background:#E8745A1A;color:#E8745A;border:1px solid #E8745A33;}
    @media(max-width:560px){.card{padding:28px 20px;}}
  </style>
</head>
<body>
  <div style="display:none;max-height:0;overflow:hidden;">${previewText}</div>
  <div class="wrapper">
    <div class="logo-wrap">
      <a href="${process.env.WEB_BASE_URL || 'https://appointly.com'}" class="logo">
        <div class="logo-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C9A84C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
        </div>
        <span class="logo-text">Appointly</span>
      </a>
    </div>
    <div class="card">${content}</div>
    <div class="footer">
      <p>Powered by <a href="${process.env.WEB_BASE_URL || 'https://appointly.com'}">Appointly</a></p>
      <p style="margin-top:4px;">© ${new Date().getFullYear()} Appointly. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;
}

// ── Helper ────────────────────────────────────────────────────
async function send(to, subject, content, previewText = '') {
  try {
    await resend.emails.send({
      from:    FROM,
      to,
      subject,
      html:    wrapEmail(content, previewText),
    });
    logger.info(`Email sent → ${to} | ${subject}`);
  } catch (err) {
    // Never throw — email failure must never break the booking flow
    logger.error(`Email failed → ${to} | ${subject}: ${err.message}`);
  }
}

// ═══════════════════════════════════════════════════════════════
// CUSTOMER-FACING EMAILS
// ═══════════════════════════════════════════════════════════════

/**
 * 1. Booking received — sent immediately when customer submits request.
 *    Sets expectations before vendor accepts/declines.
 */
async function sendBookingReceived({ customerEmail, customerName, businessName, slotDatetime }) {
  const dateStr = format(parseISO(slotDatetime), 'EEEE, MMMM d yyyy');
  const timeStr = format(parseISO(slotDatetime), 'h:mm a');

  const content = `
    <div style="margin-bottom:20px;">
      <span class="status-badge badge-pending">⏳ Pending confirmation</span>
    </div>
    <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#0A0A0F;line-height:1.2;margin-bottom:8px;">
      Booking request received!
    </h1>
    <p style="color:#8585A0;font-size:15px;line-height:1.6;margin-bottom:28px;">
      Hi ${customerName}, your request at <strong style="color:#0A0A0F;">${businessName}</strong> is being reviewed.
      You'll receive a confirmation email as soon as it's accepted.
    </p>
    <div class="divider" style="margin-top:0;"></div>
    <div class="detail-row">
      <div class="detail-icon">📅</div>
      <div><div class="detail-label">Requested date</div><div class="detail-value">${dateStr}</div></div>
    </div>
    <div class="detail-row" style="border-bottom:none;">
      <div class="detail-icon">⏰</div>
      <div><div class="detail-label">Requested time</div><div class="detail-value">${timeStr}</div></div>
    </div>
    <div class="divider"></div>
    <p style="font-size:13px;color:#8585A0;text-align:center;line-height:1.6;">
      No action needed — we'll email you once ${businessName} confirms your booking.
    </p>
  `;

  await send(
    customerEmail,
    `Booking request received at ${businessName}`,
    content,
    `Your booking request at ${businessName} on ${dateStr} at ${timeStr} has been received.`
  );
}

/**
 * 2. Booking confirmed — sent when vendor accepts.
 */
async function sendBookingConfirmation({ customerEmail, customerName, businessName, slotDatetime, ownerNote }) {
  const dateStr = format(parseISO(slotDatetime), 'EEEE, MMMM d yyyy');
  const timeStr = format(parseISO(slotDatetime), 'h:mm a');

  const content = `
    <div style="margin-bottom:24px;">
      <span class="status-badge badge-success">✓ Booking Confirmed</span>
    </div>
    <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#0A0A0F;line-height:1.2;margin-bottom:8px;">
      Your appointment is confirmed!
    </h1>
    <p style="color:#8585A0;font-size:15px;line-height:1.6;margin-bottom:28px;">
      Hi ${customerName}, <strong style="color:#0A0A0F;">${businessName}</strong> has confirmed your appointment.
    </p>
    <div class="divider" style="margin-top:0;"></div>
    <div class="detail-row">
      <div class="detail-icon">📅</div>
      <div><div class="detail-label">Date</div><div class="detail-value">${dateStr}</div></div>
    </div>
    <div class="detail-row">
      <div class="detail-icon">⏰</div>
      <div><div class="detail-label">Time</div><div class="detail-value">${timeStr}</div></div>
    </div>
    <div class="detail-row" style="border-bottom:none;">
      <div class="detail-icon">🏪</div>
      <div><div class="detail-label">Business</div><div class="detail-value">${businessName}</div></div>
    </div>
    ${ownerNote ? `
    <div class="note-box">
      <div style="font-size:11px;color:#9B7A2F;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;">Note from ${businessName}</div>
      <p style="font-size:14px;color:#0A0A0F;line-height:1.5;">${ownerNote}</p>
    </div>` : ''}
    <div class="divider"></div>
    <div style="background:#F7F5F0;border-radius:12px;padding:16px;margin-bottom:24px;">
      <p style="font-size:13px;color:#8585A0;line-height:1.6;margin:0;">
        📍 <strong style="color:#0A0A0F;">What to do next:</strong> Show up at your scheduled time.
        If you need to cancel, please contact ${businessName} directly.
      </p>
    </div>
  `;

  await send(
    customerEmail,
    `✓ Confirmed: Your appointment at ${businessName}`,
    content,
    `Your appointment at ${businessName} on ${dateStr} at ${timeStr} is confirmed.`
  );
}

/**
 * 3. Booking declined — sent when vendor declines.
 */
async function sendBookingDeclined({ customerEmail, customerName, businessName, slotDatetime, ownerNote }) {
  const dateStr = format(parseISO(slotDatetime), 'EEEE, MMMM d yyyy');
  const timeStr = format(parseISO(slotDatetime), 'h:mm a');

  const content = `
    <div style="margin-bottom:24px;">
      <span class="status-badge badge-error">✗ Booking Unavailable</span>
    </div>
    <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#0A0A0F;line-height:1.2;margin-bottom:8px;">
      Booking not available
    </h1>
    <p style="color:#8585A0;font-size:15px;line-height:1.6;margin-bottom:28px;">
      Hi ${customerName}, unfortunately <strong style="color:#0A0A0F;">${businessName}</strong>
      is unable to accept your booking for ${dateStr} at ${timeStr}.
    </p>
    ${ownerNote ? `
    <div class="note-box">
      <div style="font-size:11px;color:#9B7A2F;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;">Message from ${businessName}</div>
      <p style="font-size:14px;color:#0A0A0F;line-height:1.5;">${ownerNote}</p>
    </div>` : ''}
    <div class="divider"></div>
    <p style="font-size:15px;color:#0A0A0F;margin-bottom:20px;">
      You can try booking a different time slot:
    </p>
    <a href="${process.env.WEB_BASE_URL}/book" class="btn-primary">
      Find another time →
    </a>
  `;

  await send(
    customerEmail,
    `Booking update from ${businessName}`,
    content,
    `Your booking request at ${businessName} could not be confirmed.`
  );
}

/**
 * 4. 24-hour reminder — sent by cron job before appointment.
 */
async function sendBookingReminder({ customerEmail, customerName, businessName, businessAddress, businessPhone, slotDatetime, serviceName }) {
  const dateStr = format(parseISO(slotDatetime), 'EEEE, MMMM d yyyy');
  const timeStr = format(parseISO(slotDatetime), 'h:mm a');

  const content = `
    <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#0A0A0F;line-height:1.2;margin-bottom:8px;">
      ⏰ Appointment reminder
    </h1>
    <p style="color:#8585A0;font-size:15px;line-height:1.6;margin-bottom:28px;">
      Hi ${customerName}, just a friendly reminder about your upcoming appointment tomorrow.
    </p>
    <div class="divider" style="margin-top:0;"></div>
    <div class="detail-row">
      <div class="detail-icon">📅</div>
      <div><div class="detail-label">Date</div><div class="detail-value">${dateStr}</div></div>
    </div>
    <div class="detail-row">
      <div class="detail-icon">⏰</div>
      <div><div class="detail-label">Time</div><div class="detail-value">${timeStr}</div></div>
    </div>
    ${serviceName ? `
    <div class="detail-row">
      <div class="detail-icon">✂️</div>
      <div><div class="detail-label">Service</div><div class="detail-value">${serviceName}</div></div>
    </div>` : ''}
    <div class="detail-row" style="border-bottom:none;">
      <div class="detail-icon">📍</div>
      <div>
        <div class="detail-label">Location</div>
        <div class="detail-value">${businessName}</div>
        ${businessAddress ? `<div style="font-size:13px;color:#8585A0;margin-top:2px;">${businessAddress}</div>` : ''}
        ${businessPhone   ? `<div style="font-size:13px;color:#C9A84C;">${businessPhone}</div>` : ''}
      </div>
    </div>
    <div class="divider"></div>
    <p style="font-size:13px;color:#8585A0;text-align:center;line-height:1.6;">
      Need to cancel? Please contact ${businessName} as soon as possible.
    </p>
  `;

  await send(
    customerEmail,
    `Reminder: Your appointment at ${businessName} tomorrow at ${timeStr}`,
    content,
    `Reminder: ${businessName} appointment tomorrow at ${timeStr}.`
  );
}

// ═══════════════════════════════════════════════════════════════
// VENDOR-FACING EMAILS
// ═══════════════════════════════════════════════════════════════

/**
 * 5. New booking alert — email backup sent to vendor alongside push notification.
 */
async function sendNewBookingAlert({ ownerEmail, businessName, customerName, customerPhone, customerEmail, slotDatetime, note }) {
  const dateStr = format(parseISO(slotDatetime), 'EEEE, MMMM d yyyy');
  const timeStr = format(parseISO(slotDatetime), 'h:mm a');

  const content = `
    <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#0A0A0F;margin-bottom:8px;">
      New booking request 📅
    </h1>
    <p style="color:#8585A0;font-size:15px;margin-bottom:24px;">
      You have a new appointment request for <strong style="color:#0A0A0F;">${businessName}</strong>.
    </p>
    <div class="detail-row">
      <div class="detail-icon">👤</div>
      <div><div class="detail-label">Customer</div><div class="detail-value">${customerName}</div></div>
    </div>
    <div class="detail-row">
      <div class="detail-icon">📱</div>
      <div><div class="detail-label">Phone</div>
        <div class="detail-value"><a href="tel:${customerPhone}" style="color:#C9A84C;">${customerPhone}</a></div>
      </div>
    </div>
    <div class="detail-row">
      <div class="detail-icon">✉️</div>
      <div><div class="detail-label">Email</div>
        <div class="detail-value"><a href="mailto:${customerEmail}" style="color:#C9A84C;">${customerEmail}</a></div>
      </div>
    </div>
    <div class="detail-row">
      <div class="detail-icon">📅</div>
      <div><div class="detail-label">Date</div><div class="detail-value">${dateStr}</div></div>
    </div>
    <div class="detail-row" style="border-bottom:none;">
      <div class="detail-icon">⏰</div>
      <div><div class="detail-label">Time</div><div class="detail-value">${timeStr}</div></div>
    </div>
    ${note ? `
    <div class="note-box">
      <div style="font-size:11px;color:#9B7A2F;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;">Customer note</div>
      <p style="font-size:14px;color:#0A0A0F;line-height:1.5;">${note}</p>
    </div>` : ''}
    <div class="divider"></div>
    <p style="font-size:14px;color:#8585A0;text-align:center;">
      Open the Appointly app to accept or decline this request.
    </p>
  `;

  await send(
    ownerEmail,
    `New booking: ${customerName} — ${dateStr} at ${timeStr}`,
    content,
    `${customerName} has requested an appointment at ${timeStr} on ${dateStr}`
  );
}

/**
 * 6. Trial expiry warning — sent to vendor.
 */
async function sendTrialExpiryWarning({ ownerEmail, businessName, daysLeft }) {
  const urgency = daysLeft === 0 ? 'has expired' : `ends in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`;

  const content = `
    <div style="text-align:center;margin-bottom:28px;">
      <div style="font-size:48px;margin-bottom:12px;">${daysLeft === 0 ? '🔴' : '⚠️'}</div>
      <h1 style="font-family:Georgia,serif;font-size:26px;font-weight:700;color:#0A0A0F;">
        Your free trial ${urgency}
      </h1>
    </div>
    <p style="color:#8585A0;font-size:15px;line-height:1.6;margin-bottom:24px;">
      Your Appointly free trial for <strong style="color:#0A0A0F;">${businessName}</strong> ${urgency}.
      ${daysLeft === 0 ? 'Your booking page is currently paused.' : 'Add a payment method to keep accepting bookings.'}
    </p>
    <div style="background:#0A0A0F;border-radius:16px;padding:24px;text-align:center;margin-bottom:24px;">
      <p style="color:#C9A84C;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:8px;">Continue with</p>
      <p style="color:#F7F5F0;font-family:Georgia,serif;font-size:36px;font-weight:700;margin-bottom:4px;">$1<span style="font-size:18px;color:#8585A0;">/day</span></p>
      <p style="color:#8585A0;font-size:13px;">Billed monthly (~$30/mo) · Cancel anytime</p>
    </div>
    <div style="text-align:center;">
      <a href="${process.env.WEB_BASE_URL}/admin/settings" class="btn-primary">
        Add payment method →
      </a>
    </div>
  `;

  await send(
    ownerEmail,
    daysLeft === 0
      ? `🔴 Your Appointly trial has expired — add payment to continue`
      : `⚠️ ${daysLeft} day${daysLeft > 1 ? 's' : ''} left in your Appointly trial`,
    content
  );
}

// ── Exports ───────────────────────────────────────────────────
module.exports = {
  sendBookingReceived,       // customer — request received (immediate)
  sendBookingConfirmation,   // customer — vendor accepted
  sendBookingDeclined,       // customer — vendor declined
  sendBookingReminder,       // customer — 24h reminder (cron)
  sendNewBookingAlert,       // vendor   — new booking email backup
  sendTrialExpiryWarning,    // vendor   — trial ending
};
