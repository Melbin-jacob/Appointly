import { en, format } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import Link from 'next/link';

import { isBookable, setupStatus } from '@/server/queries/setup';
import { getSessionContext } from '@/server/session';
import { createCookieClient } from '@/server/supabase';

export const metadata: Metadata = { title: en.dashboard.title };

function fmtDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

/** Dashboard. Stats and panels arrive with the Dashboard item (Phase 3). The layout handles auth. */
export default async function AdminPage() {
  const biz = (await getSessionContext())?.business;
  if (!biz) return null;
  const ready = isBookable(await setupStatus(await createCookieClient(), biz.id));
  return (
    <>
      <h1 className="mb-6 text-3xl">{en.dashboard.title}</h1>
      {ready ? null : (
        <section
          aria-labelledby="setup-card"
          className="rounded-card border-gold bg-gold-lt mb-6 flex flex-wrap items-center justify-between gap-4 border p-6"
        >
          <div className="min-w-0">
            <h2 id="setup-card" className="mb-1 text-xl">
              {en.setup.dashboardCard.title}
            </h2>
            <p className="text-ink-2">{en.setup.dashboardCard.body}</p>
          </div>
          <Link
            href="/admin/setup"
            className="bg-gold text-on-gold rounded-control inline-flex min-h-11 items-center px-4 font-semibold hover:brightness-95"
          >
            {en.setup.dashboardCard.cta}
          </Link>
        </section>
      )}
      <section className="rounded-card border-border bg-card shadow-card border p-6">
        <h2 className="mb-2 text-xl">{en.dashboard.emptyTitle}</h2>
        <p className="text-ink-2">{en.dashboard.emptyBody}</p>
        {biz.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
          <p className="bg-gold-lt text-ink-2 rounded-control mt-4 inline-block px-3 py-1">
            {format(en.dashboard.trialEnds, { date: fmtDate(biz.trialEndsAt, biz.timezone) })}
          </p>
        ) : null}
      </section>
    </>
  );
}
