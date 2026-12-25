import { formatPrice, PRICING } from '@appointly/shared';
import type { Metadata } from 'next';
import Link from 'next/link';

import { getServerCopy } from '@/lib/i18n/server';
import { primaryLink, secondaryLink, site } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  const l = t.marketing.landing;
  return {
    title: { absolute: site('{product} — ' + l.metaTitle, t.locale) },
    description: site(l.metaDescription, t.locale),
  };
}

/** Marketing landing page (static). */
export default async function Landing() {
  const t = await getServerCopy();
  const l = t.marketing.landing;
  return (
    <>
      <section className="mx-auto flex max-w-5xl flex-col gap-6 px-4 pt-14 pb-12 sm:pt-20">
        <h1 className="max-w-3xl text-4xl leading-tight sm:text-5xl">{l.heroTitle}</h1>
        <p className="text-ink-2 max-w-2xl text-lg">{l.heroBody}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/signup" className={primaryLink}>
            {t.marketing.nav.startTrial}
          </Link>
          <Link href="/pricing" className={secondaryLink}>
            {l.seePricing}
          </Link>
        </div>
        <p className="text-ink-3 text-sm">{site(l.trialNote, t.locale)}</p>
      </section>

      <section aria-labelledby="features" className="bg-card border-border border-y">
        <div className="mx-auto max-w-5xl px-4 py-12">
          <h2 id="features" className="mb-8 text-3xl">
            {l.featuresTitle}
          </h2>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {l.features.map((f) => (
              <li key={f.title} className="flex flex-col gap-2">
                <span aria-hidden="true" className="text-3xl">
                  {f.icon}
                </span>
                <h3 className="text-lg font-semibold">{f.title}</h3>
                <p className="text-ink-2">{f.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="steps" className="mx-auto max-w-5xl px-4 py-12">
        <h2 id="steps" className="mb-8 text-3xl">
          {l.stepsTitle}
        </h2>
        <ol className="grid gap-6 sm:grid-cols-3">
          {l.steps.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="bg-gold text-on-gold flex size-9 shrink-0 items-center justify-center rounded-full font-bold"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="text-ink-2">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="for" className="mx-auto max-w-5xl px-4 pb-12">
        <h2 id="for" className="mb-4 text-2xl">
          {l.forTitle}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {l.forList.map((x) => (
            <li key={x} className="rounded-control border-border bg-card border px-3 py-1">
              {x}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pricing-teaser" className="mx-auto max-w-5xl px-4 pb-4">
        <div className="rounded-card border-border bg-card shadow-card flex flex-col gap-3 border p-6">
          <h2 id="pricing-teaser" className="text-2xl">
            {l.pricingTitle}
          </h2>
          <p className="text-lg">
            {site(l.pricingBody, t.locale, {
              business: formatPrice(PRICING.businessMonthly, t.locale),
              staff: formatPrice(PRICING.staffMonthly, t.locale),
            })}
          </p>
          <div>
            <Link href="/pricing" className={secondaryLink}>
              {l.seePricing}
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="cta" className="mx-auto max-w-5xl px-4 pt-12 text-center">
        <h2 id="cta" className="text-3xl">
          {site(l.ctaTitle, t.locale)}
        </h2>
        <p className="text-ink-2 mx-auto mt-2 max-w-xl">{l.ctaBody}</p>
        <Link href="/signup" className={`${primaryLink} mt-6`}>
          {t.marketing.nav.startTrial}
        </Link>
      </section>
    </>
  );
}
