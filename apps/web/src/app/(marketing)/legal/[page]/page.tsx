import { BRAND } from '@appointly/shared';
import { en, format, LEGAL_DRAFT_DATE, type LegalPageId } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { dateFmt } from '@/lib/i18n/intl';
import { getServerCopy } from '@/lib/i18n/server';
import { site } from '@/lib/site';

const PAGES = Object.keys(en.legal.pages) as LegalPageId[];
const isPage = (v: string): v is LegalPageId => (PAGES as string[]).includes(v);

export const dynamicParams = false;
export function generateStaticParams() {
  return PAGES.map((page) => ({ page }));
}

export async function generateMetadata({ params }: PageProps<'/legal/[page]'>): Promise<Metadata> {
  const { page } = await params;
  if (!isPage(page)) return {};
  const doc = en.legal.pages[page];
  return {
    title: doc.title,
    description: site(doc.description, 'en'),
    // Drafts stay out of search results until the lawyer review (D-17).
    robots: { index: false, follow: true },
  };
}

/** Terms, Privacy, Cancellation: a corrected draft pending legal review (D-17). */
export default async function LegalDocument({ params }: PageProps<'/legal/[page]'>) {
  const { page } = await params;
  if (!isPage(page)) notFound();
  const t = await getServerCopy();
  const doc = en.legal.pages[page];
  const draftDate = dateFmt(t.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${LEGAL_DRAFT_DATE}T12:00:00Z`),
  );
  // The documents stay in English until the legal review (D-19); mark them so screen readers switch voice.
  const docLang = t.locale === 'en' ? undefined : 'en';
  return (
    <article className="mx-auto max-w-3xl px-4 pt-10" aria-labelledby="legal-title">
      <nav aria-label={t.marketing.footer.legal} className="mb-6">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {PAGES.map((id) => (
            <li key={id}>
              <Link
                href={`/legal/${id}`}
                aria-current={id === page ? 'page' : undefined}
                className="text-ink-2 aria-[current=page]:text-ink inline-block py-1 underline-offset-2 hover:underline aria-[current=page]:font-semibold"
              >
                {t.legal.nav[id]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p
        role="note"
        className="rounded-control border-gold bg-gold-lt text-ink mb-6 border px-4 py-3 text-sm font-semibold"
      >
        {t.legal.draftBanner}
      </p>
      {docLang ? (
        <p role="note" className="rounded-control border-border bg-card mb-6 border px-4 py-3 text-sm">
          {t.legal.englishOnly}
        </p>
      ) : null}
      <h1 id="legal-title" lang={docLang} className="text-4xl">
        {doc.title}
      </h1>
      <p className="text-ink-3 mt-1 text-sm">{format(t.legal.updated, { date: draftDate })}</p>
      <p lang={docLang} className="mt-6 text-lg">
        {site(doc.intro, 'en')}
      </p>

      <nav aria-labelledby="legal-toc" className="border-border my-8 border-y py-4">
        <h2 id="legal-toc" className="mb-2 font-semibold">
          {t.legal.contents}
        </h2>
        <ol lang={docLang} className="grid text-sm sm:grid-cols-2">
          {doc.sections.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="text-ink-2 hover:text-ink inline-block py-1.5 underline-offset-2 hover:underline"
              >
                {s.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div lang={docLang} className="flex flex-col gap-8">
        {doc.sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-6">
            <h2 id={`${s.id}-h`} className="mb-3 text-2xl">
              {s.heading}
            </h2>
            <div className="text-ink-2 flex flex-col gap-3 leading-relaxed">
              {s.body.map((b, i) =>
                typeof b === 'string' ? (
                  <p key={i}>{site(b, 'en')}</p>
                ) : (
                  <ul key={i} className="flex list-disc flex-col gap-1 ps-6">
                    {b.map((item) => (
                      <li key={item}>{site(item, 'en')}</li>
                    ))}
                  </ul>
                ),
              )}
            </div>
          </section>
        ))}
      </div>

      <p className="border-border mt-10 border-t pt-4 text-sm [overflow-wrap:anywhere]">
        {format(t.legal.questions, { email: '' })}
        <a
          className="text-gold-text underline"
          href={`mailto:${page === 'privacy' ? BRAND.emails.privacy : BRAND.emails.legal}`}
        >
          {page === 'privacy' ? BRAND.emails.privacy : BRAND.emails.legal}
        </a>
      </p>
    </article>
  );
}
