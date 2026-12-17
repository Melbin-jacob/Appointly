/** Allowed booking grid lengths in minutes (PRD §2.3). */
export const SLOT_MINUTES = [15, 30, 45, 60] as const;
export type SlotMinutes = (typeof SLOT_MINUTES)[number];
export const DEFAULT_SLOT_MINUTES: SlotMinutes = 30;

/** Show-up prompt fires this many minutes after start (PRD §2.2 E). */
export const SHOWUP_DELAY_MIN = 5;

/** Pending hold policy (D-02). */
export const PENDING_ESCALATE_AFTER_HOURS = 12;
export const PENDING_HOLD_MAX_HOURS = 24;

/** Weekday convention everywhere: 0 = Monday … 6 = Sunday. */
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Default opening hours for a new business: Mon–Sat 9:00–18:00, Sunday closed (PRD §2.3). */
export const DEFAULT_OPEN_MIN = 9 * 60;
export const DEFAULT_CLOSE_MIN = 18 * 60;

export const MAX_SPECIAL_DAYS = 60;
export const DEFAULT_TIMEZONE = 'America/Toronto';
export const DEFAULT_CURRENCY = 'CAD';

export const SUBSCRIPTION_STATUSES = ['trialing', 'active', 'past_due', 'canceled', 'restricted'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const MEMBER_ROLES = ['owner', 'staff'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const SUPPORTED_LOCALES = ['en', 'es', 'fr', 'ar', 'pt', 'hi', 'zh', 'ta', 'pl'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const RTL_LOCALES: readonly Locale[] = ['ar'];
