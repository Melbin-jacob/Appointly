import { formatPrice, type Locale, monthlyPrice, PRICING } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import Link from 'next/link';

import { numberFmt } from '@/lib/i18n/intl';
import { getServerCopy } from '@/lib/i18n/server';
import { primaryLink, site } from '@/lib/site';

import { PriceCalculator } from './PriceCalculator';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  const p = t.marketing.pricing;
  return { title: p.metaTitle, description: site(p.metaDescription, t.locale) };
}

/** "About $1 a day" for a monthly price (30-day month). */
function perDay(monthly: number, locale: Locale): string {
  return numberFmt(locale, {
    style: 'currency',
    currency: PRICING.currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: monthly % 30 === 0 ? 0 : 2,
  }).format(monthly / 30);
}

export default async function PricingPage() {
  const t = await getServerCopy();
  const p = t.marketing.pricing;
  const cards = [
    { title: p.businessTitle, price: PRICING.businessMonthly, hint: p.businessHint },
    { title: p.staffTitle, price: PRICING.staffMonthly, hint: p.staffHint },
  ];
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pt-12">
      <div>
        <h1 className="text-4xl">{p.title}</h1>
        <p className="text-ink-2 mt-2 max-w-2xl text-lg">{p.intro}</p>
        <p className="text-ink-3 mt-2 text-sm">{site(t.marketing.landing.trialNote, t.locale)}</p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <li
            key={c.title}
            className="rounded-card border-border bg-card shadow-card flex flex-col gap-1 border p-6"
          >
            <h2 className="text-xl font-semibold">{c.title}</h2>
            <p>
              <span className="font-heading text-4xl font-bold">{formatPrice(c.price, t.locale)}</span>{' '}
              <span className="text-ink-2">{p.perMonth}</span>
            </p>
            <p className="text-ink-2 text-sm">{format(c.hint, { perDay: perDay(c.price, t.locale) })}</p>
          </li>
        ))}
      </ul>
      <p className="text-ink-2 -mt-6 text-sm">{p.currencyNote}</p>

      <div className="grid gap-6 lg:grid-cols-2">
        <PriceCalculator />
        <section aria-labelledby="examples">
          <h2 id="examples" className="mb-3 text-2xl">
            {p.examplesTitle}
          </h2>
          <table className="w-full text-start">
            <caption className="text-ink-3 mb-2 text-start text-sm">{p.examplesCaption}</caption>
            <thead>
              <tr className="border-border border-b">
                <th scope="col" className="py-2 text-start">
                  {p.teamHeader}
                </th>
                <th scope="col" className="py-2 text-end">
                  {p.priceHeader}
                </th>
              </tr>
            </thead>
            <tbody>
              {PRICING.examples.map((n) => (
                <tr key={n} className="border-border border-b">
                  <th scope="row" className="py-2 text-start font-normal">
                    {n === 0 ? p.teamSoloLabel : plural(t.locale, p.teamSize, n)}
                  </th>
                  <td className="py-2 text-end font-semibold">{formatPrice(monthlyPrice(n), t.locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <section aria-labelledby="included">
        <h2 id="included" className="mb-3 text-2xl">
          {p.includedTitle}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {p.included.map((x) => (
            <li key={x} className="flex gap-2">
              <span aria-hidden="true" className="text-teal">
                ✓
              </span>
              {x}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq">
        <h2 id="faq" className="mb-3 text-2xl">
          {p.faqTitle}
        </h2>
        <dl className="flex flex-col gap-4">
          {p.faq.map((f) => (
            <div key={f.q}>
              <dt className="font-semibold">{f.q}</dt>
              <dd className="text-ink-2">{site(f.a, t.locale)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4">
          <Link href="/legal/cancellation" className="text-gold-text font-semibold underline">
            {p.cancellationLink}
          </Link>
        </p>
      </section>

      <div className="text-center">
        <Link href="/signup" className={primaryLink}>
          {t.marketing.nav.startTrial}
        </Link>
      </div>
    </div>
  );
}
