import type { ErrorCode } from '../errors';

/**
 * English copy. Other locales (D-11) mirror this shape; keep PRD §5.4 microcopy verbatim where it exists.
 * Brand name is interpolated from `BRAND`, never written here.
 */
export const en = {
  errors: {
    VALIDATION: 'Some details need fixing. Check the highlighted fields.',
    UNAUTHENTICATED: 'Please sign in to continue.',
    EMAIL_NOT_CONFIRMED: 'Confirm your email address first — check your inbox for the link.',
    FORBIDDEN: "You don't have access to that.",
    NOT_FOUND: "We couldn't find that.",
    BUSINESS_NOT_FOUND: "We couldn't find that business.",
    INVITE_NOT_FOUND: 'Invitation not found',
    METHOD_NOT_ALLOWED: "That action isn't supported.",
    CONFLICT: 'Something changed in the meantime. Refresh and try again.',
    SLOT_TAKEN: 'That time was just taken. Pick another time.',
    USERNAME_TAKEN: 'That username is taken. Try another one.',
    ALREADY_HAS_BUSINESS: 'You already own a business on this account.',
    IDEMPOTENCY_CONFLICT: 'This request was already sent with different details.',
    INVITE_EXPIRED: 'This invitation has expired. Ask your admin to send a new one.',
    PAYLOAD_TOO_LARGE: 'That is too large to upload.',
    SHOP_CLOSED: 'The shop is closed that day.',
    STAFF_OFF: "That team member isn't working then.",
    OUTSIDE_HOURS: 'That time is outside opening hours.',
    CLIENT_BLOCKED: "This booking can't be made. Please contact the business.",
    VERIFICATION_REQUIRED: 'Enter the code we emailed you to confirm your booking.',
    SUBSCRIPTION_INACTIVE: 'This account is read-only until a paid plan is active.',
    RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
    INTERNAL: 'Something went wrong on our side. Please try again.',
    SERVICE_UNAVAILABLE: 'The service is temporarily unavailable. Please try again shortly.',
  } satisfies Record<ErrorCode, string>,
  auth: {
    signInTitle: 'Sign in',
    signUpTitle: 'Create your account',
    email: 'Email',
    password: 'Password',
    newPassword: 'New password',
    signInCta: 'Sign in',
    signUpCta: 'Create account',
    signOut: 'Sign out',
    forgotPassword: 'Forgot your password?',
    noAccount: 'New here? Create an account',
    haveAccount: 'Already have an account? Sign in',
    resetTitle: 'Reset your password',
    resetHint: "Enter your email and we'll send you a link to choose a new password.",
    resetCta: 'Send reset link',
    resetSent: 'If an account exists for that email, a reset link is on its way.',
    updatePasswordTitle: 'Choose a new password',
    updatePasswordCta: 'Save new password',
    passwordUpdated: 'Password updated ✓',
    checkEmailTitle: 'Check your email',
    checkEmailBody: 'We sent a confirmation link to {email}. Open it to activate your account.',
    invalidCredentials: 'That email and password don\u2019t match.',
    linkInvalid: 'That link is invalid or has expired. Request a new one.',
  },
  onboarding: {
    title: 'Set up your business',
    hint: 'You can change all of this later in Settings.',
    businessName: 'Business name',
    username: 'Booking link name',
    usernameHint: 'Your booking page will be {url}',
    address: 'Address',
    phone: 'Phone (optional)',
    timezone: 'Time zone',
    cta: 'Create business',
  },
  dashboard: {
    title: 'Dashboard',
    welcome: 'Welcome, {name}',
    emptyTitle: 'Your dashboard is ready',
    emptyBody: 'Next: set your hours, add services and invite your team.',
    trialEnds: 'Free trial ends {date}',
    noBusiness: "You're signed in, but you aren't part of a business yet. Ask your admin for an invite.",
  },
  shell: {
    skipToContent: 'Skip to content',
    mainNav: 'Main',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    signedInAs: 'Signed in as {email}',
    nav: {
      dashboard: 'Dashboard',
    },
    theme: {
      label: 'Theme',
      system: 'System',
      light: 'Light',
      dark: 'Dark',
    },
  },
  common: {
    loading: 'One moment…',
    retry: 'Try again',
    continue: 'Continue',
  },
  email: {
    // PRD §5.4 invite body; {link} is the personal /join link.
    staffInviteSubject: "You're invited to join {business}",
    staffInviteBody:
      "Hi {name},\n\nYou've been invited to join {business} on {product}. Open this link while signed in, then create your profile and set your hours and availability:\n\n{link}\n\nThis link is personal to you.",
    // D-14: one-time code for public bookings.
    verifyCodeSubject: '{code} is your {business} booking code',
    verifyCodeBody:
      "Your code to confirm a booking with {business} is:\n\n{code}\n\nIt expires in 10 minutes. If you didn't ask for it, you can ignore this email.",
  },
  // Notifications service (PRD §2.1 matrix). {when} is business-local; {link} is the customer's manage link.
  notify: {
    customer: {
      requestedSubject: 'Request received: {service} at {business}',
      requestedBody:
        "Hi {name},\n\nThanks! {business} has your request for {service} with {staff} on {when}. We'll email you as soon as it's confirmed.\n\nView or cancel: {link}",
      acceptedSubject: 'Confirmed: {service} at {business}, {when}',
      acceptedBody:
        "Hi {name},\n\nYou're booked: {service} with {staff} on {when} at {business}.{note}\n\nView or cancel: {link}",
      declinedSubject: "{business} couldn't take your booking",
      declinedBody:
        "Hi {name},\n\nSorry, {business} couldn't take your request for {service} on {when}.{note}\n\nYou can pick another time: {bookLink}",
      cancelledSubject: 'Cancelled: {service} at {business}, {when}',
      cancelledBody:
        'Hi {name},\n\nYour booking for {service} with {staff} on {when} at {business} has been cancelled.{note}\n\nBook again: {bookLink}',
      expiredSubject: 'Your request to {business} has expired',
      expiredBody:
        "Hi {name},\n\n{business} didn't answer your request for {service} on {when} in time, so the time has been released. Sorry about that.\n\nYou can pick another time: {bookLink}",
      reminderSubject: 'Reminder: {service} at {business}, {when}',
      reminderBody:
        'Hi {name},\n\nSee you soon: {service} with {staff} on {when} at {business}, {address}.\n\nView or cancel: {link}',
      noteLine: '\n\nNote from {business}: {note}',
    },
    owner: {
      trialEndedTitle: 'Your free trial has ended',
      trialEndedBody: 'Online booking for {business} is paused. Choose a plan to turn it back on.',
      trialEndedSubject: 'Your {product} trial for {business} has ended',
      trialEndedEmail:
        'Hi,\n\nThe free trial for {business} has ended, so your booking page is no longer taking new requests. Your data is safe.\n\nChoose a plan to turn bookings back on: {link}',
    },
    sms: {
      accepted: '{business}: confirmed {service} {when}. Manage: {link}',
      declined: "{business}: sorry, we couldn't take your {service} request for {when}.",
      reminder: '{business}: reminder, {service} {when}. Manage: {link}',
      cancelled: '{business}: your {service} on {when} has been cancelled.',
    },
    staff: {
      requestedTitle: 'New booking request',
      requestedBody: '{customer} · {service} · {when}',
      cancelledTitle: 'Booking cancelled',
      cancelledBody: '{customer} cancelled {service} · {when}',
      expiredTitle: 'Request expired',
      expiredBody: 'No answer in time: {customer} · {service} · {when}',
      escalatedTitle: 'Request waiting 12 h',
      escalatedBody: '{staff} has not answered {customer} · {service} · {when}',
      showupTitle: 'Did {customer} show up?',
      showupBody: '{service} · {when}. Tap to answer.',
    },
  },
} as const;

export type Copy = typeof en;
