import { en, format } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import Link from 'next/link';

import { isBookable, setupStatus } from '@/server/queries/setup';
import { getSessionContext } from '@/server/session';
import { createCookieClient } from '@/server/supabase';

import { DashboardPanels } from './DashboardPanels';

export const metadata: Metadata = { title: en.dashboard.title };

function fmtDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

/** Owner dashboard: setup card (until bookable), today's figures and appointment lists. The layout handles auth. */
export default async function AdminPage() {
  const biz = (await getSessionContext())?.business;
  if (!biz) return null;
  const ready = isBookable(await setupStatus(await createCookieClient(), biz.id));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{en.dashboard.title}</h1>
        {biz.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
          <p className="bg-gold-lt text-ink-2 rounded-control px-3 py-1">
            {format(en.dashboard.trialEnds, { date: fmtDate(biz.trialEndsAt, biz.timezone) })}
          </p>
        ) : null}
      </div>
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
      <DashboardPanels />
    </>
  );
}
