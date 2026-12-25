import { DEFAULT_LOCALE, intlLocale, type Locale } from './i18n';

/**
 * Public pricing (D-12, D-17). Flat monthly prices, marketed as "$1/day": the business itself is one seat and
 * every listed team member (with or without a login) is another. Before tax; Stripe Tax adds HST/GST/QST.
 * Billing (Phase 5) must charge these same amounts.
 */
export const PRICING = {
  currency: 'CAD',
  /** Per month, for the business (the owner's seat). */
  businessMonthly: 30,
  /** Per month, per listed team member. */
  staffMonthly: 15,
  /** Matches the server's `TRIAL_DAYS` default; no card is asked for during the trial (D-17). */
  trialDays: 14,
  /** Team sizes the pricing examples show. */
  examples: [0, 1, 3],
  /** Upper bound for the calculator (the product targets 1–10 staff; larger teams are still priced the same). */
  maxStaff: 50,
} as const;

/** Monthly price before tax for a business with `staff` listed team members (clamped to 0…maxStaff). */
export function monthlyPrice(staff: number): number {
  const n = Number.isFinite(staff) ? Math.min(PRICING.maxStaff, Math.max(0, Math.floor(staff))) : 0;
  return PRICING.businessMonthly + n * PRICING.staffMonthly;
}

/** "$45" (en) / "45 $" (fr) in CAD for the given app locale (whole dollars). */
export function formatPrice(amount: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency: PRICING.currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(amount);
}
