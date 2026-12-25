import { BRAND } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import Link from 'next/link';

import { LanguagePicker } from '@/components/ui/LanguagePicker';
import { getServerCopy } from '@/lib/i18n/server';
import { site } from '@/lib/site';

/** Marketing / legal footer: product and legal links, contacts, company. */
export async function SiteFooter() {
  const t = await getServerCopy();
  const f = t.marketing.footer;
  const heading = 'text-ink mb-2 font-semibold';
  const link = 'text-ink-2 hover:text-ink inline-block py-1 underline-offset-2 hover:underline';
  return (
    <footer className="border-border text-ink-2 mt-16 border-t text-sm">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:grid-cols-3">
        <nav aria-labelledby="footer-product">
          <h2 id="footer-product" className={heading}>
            {f.product}
          </h2>
          <ul>
            <li>
              <Link href="/pricing" className={link}>
                {t.marketing.nav.pricing}
              </Link>
            </li>
            <li>
              <Link href="/signup" className={link}>
                {t.marketing.nav.startTrial}
              </Link>
            </li>
            <li>
              <Link href="/login" className={link}>
                {t.marketing.nav.signIn}
              </Link>
            </li>
          </ul>
        </nav>
        <nav aria-labelledby="footer-legal">
          <h2 id="footer-legal" className={heading}>
            {f.legal}
          </h2>
          <ul>
            <li>
              <Link href="/legal/terms" className={link}>
                {t.legal.pages.terms.title}
              </Link>
            </li>
            <li>
              <Link href="/legal/privacy" className={link}>
                {t.legal.pages.privacy.title}
              </Link>
            </li>
            <li>
              <Link href="/legal/cancellation" className={link}>
                {t.legal.pages.cancellation.title}
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <h2 className={heading}>{f.contact}</h2>
          <p className="[overflow-wrap:anywhere]">
            {format(f.support, { email: '' })}
            <a className={link} href={`mailto:${BRAND.emails.support}`}>
              {BRAND.emails.support}
            </a>
          </p>
          <p className="[overflow-wrap:anywhere]">
            {format(f.privacy, { email: '' })}
            <a className={link} href={`mailto:${BRAND.emails.privacy}`}>
              {BRAND.emails.privacy}
            </a>
          </p>
          <p className="mt-4">{site(f.copyright, t.locale, { year: new Date().getFullYear() })}</p>
          <p>{f.madeIn}</p>
          <div className="mt-4">
            <LanguagePicker />
          </div>
        </div>
      </div>
    </footer>
  );
}
