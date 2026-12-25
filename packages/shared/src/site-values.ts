import { BRAND } from './brand';
import { formatPrice, PRICING } from './pricing';

/** Values for the `{placeholders}` in marketing and legal copy (brand, contacts, prices). */
export function siteValues(): Record<string, string | number> {
  return {
    product: BRAND.name,
    entity: BRAND.legalEntity,
    support: BRAND.emails.support,
    privacy: BRAND.emails.privacy,
    billing: BRAND.emails.billing,
    legal: BRAND.emails.legal,
    trialDays: PRICING.trialDays,
    currency: PRICING.currency,
    business: formatPrice(PRICING.businessMonthly),
    staff: formatPrice(PRICING.staffMonthly),
  };
}
