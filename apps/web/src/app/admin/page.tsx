import { en, format } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { getSessionContext } from '@/server/session';

export const metadata: Metadata = { title: en.dashboard.title };

function fmtDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

/** Dashboard. Stats and panels arrive with the Dashboard item (Phase 3). The layout handles auth. */
export default async function AdminPage() {
  const biz = (await getSessionContext())?.business;
  if (!biz) return null;
  return (
    <>
      <h1 className="mb-6 text-3xl">{en.dashboard.title}</h1>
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
