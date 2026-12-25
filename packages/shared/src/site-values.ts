import { BRAND } from './brand';
import { DEFAULT_LOCALE, type Locale } from './i18n';
import { formatPrice, PRICING } from './pricing';

/** Values for the `{placeholders}` in marketing and legal copy (brand, contacts, prices). */
export function siteValues(locale: Locale = DEFAULT_LOCALE): Record<string, string | number> {
  return {
    product: BRAND.name,
    entity: BRAND.legalEntity,
    support: BRAND.emails.support,
    privacy: BRAND.emails.privacy,
    billing: BRAND.emails.billing,
    legal: BRAND.emails.legal,
    trialDays: PRICING.trialDays,
    currency: PRICING.currency,
    business: formatPrice(PRICING.businessMonthly, locale),
    staff: formatPrice(PRICING.staffMonthly, locale),
  };
}
