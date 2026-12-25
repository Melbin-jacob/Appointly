import { intlLocale, type Locale } from '../i18n';
import { format } from './format';

/**
 * A counted phrase: one entry per CLDR plural category the language uses (`Intl.PluralRules`). English needs
 * `one` + `other`; French treats 0 and 1 as `one`; Polish adds `few` / `many`; Arabic uses all six. `other` is
 * required and is the fallback for any category a locale leaves out.
 */
export interface Plural {
  readonly zero?: string;
  readonly one?: string;
  readonly two?: string;
  readonly few?: string;
  readonly many?: string;
  readonly other: string;
}

const rulesCache = new Map<Locale, Intl.PluralRules>();

/** Picks the form for `n` in `locale` and fills `{n}` (plus any other placeholders). */
export function plural(
  locale: Locale,
  msg: Plural,
  n: number,
  values: Record<string, string | number> = {},
): string {
  let rules = rulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(intlLocale(locale));
    rulesCache.set(locale, rules);
  }
  const form = msg[rules.select(n)] ?? msg.other;
  return format(form, { n, ...values });
}
