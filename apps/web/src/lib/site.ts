import { type Locale, siteValues } from '@appointly/shared';
import { format } from '@appointly/shared/copy';

/** Fill marketing / legal copy: brand, contacts and prices (formatted for `locale`), plus page-specific values. */
export function site(template: string, locale: Locale, extra: Record<string, string | number> = {}): string {
  return format(template, { ...siteValues(locale), ...extra });
}

export const primaryLink =
  'rounded-control bg-gold text-on-gold focus-visible:ring-gold-ring inline-flex min-h-11 items-center justify-center px-5 font-semibold focus-visible:ring-2 focus-visible:outline-none';
export const secondaryLink =
  'rounded-control border-border bg-card focus-visible:ring-gold-ring inline-flex min-h-11 items-center justify-center border px-5 font-semibold focus-visible:ring-2 focus-visible:outline-none';
