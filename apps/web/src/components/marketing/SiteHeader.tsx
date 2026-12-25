import { BRAND } from '@appointly/shared';
import Link from 'next/link';

import { getServerCopy } from '@/lib/i18n/server';
import { primaryLink, site } from '@/lib/site';

/** Marketing header: brand, Pricing, Sign in, Start free trial. Wraps at 400 px. */
export async function SiteHeader() {
  const t = await getServerCopy();
  const m = t.marketing.nav;
  return (
    <header className="border-border border-b">
      <nav
        aria-label={m.label}
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
      >
        <Link
          href="/"
          aria-label={site(m.home, t.locale)}
          className="font-heading text-gold-text min-h-11 content-center text-2xl font-bold"
        >
          {BRAND.name}
        </Link>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <li>
            <Link href="/pricing" className="min-h-11 content-center font-semibold hover:underline">
              {m.pricing}
            </Link>
          </li>
          <li>
            <Link href="/login" className="min-h-11 content-center font-semibold hover:underline">
              {m.signIn}
            </Link>
          </li>
          <li>
            <Link href="/signup" className={primaryLink}>
              {m.startTrial}
            </Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
