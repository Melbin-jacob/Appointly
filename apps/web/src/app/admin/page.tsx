import type { Locale } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import Link from 'next/link';

import { dateFmt } from '@/lib/i18n/intl';
import { getServerCopy } from '@/lib/i18n/server';
import { isBookable, setupStatus } from '@/server/queries/setup';
import { getSessionContext } from '@/server/session';
import { createCookieClient } from '@/server/supabase';

import { DashboardPanels } from './DashboardPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.dashboard.title };
}

function fmtDate(iso: string, timeZone: string, locale: Locale): string {
  return dateFmt(locale, { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

/** Owner dashboard: setup card (until bookable), today's figures and appointment lists. The layout handles auth. */
export default async function AdminPage() {
  const t = await getServerCopy();
  const biz = (await getSessionContext())?.business;
  if (!biz) return null;
  const ready = isBookable(await setupStatus(await createCookieClient(), biz.id));
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{t.dashboard.title}</h1>
        {biz.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
          <p className="bg-gold-lt text-ink-2 rounded-control px-3 py-1">
            {format(t.dashboard.trialEnds, { date: fmtDate(biz.trialEndsAt, biz.timezone, t.locale) })}
          </p>
        ) : null}
      </div>
      {biz.subscriptionStatus !== 'trialing' && biz.subscriptionStatus !== 'active' ? (
        // Billing status: booking is paused (trial over, payment failed or canceled). Plans come in Phase 5.
        <p role="status" className="rounded-control bg-amber-bg text-ink mb-6 px-4 py-3">
          {format(t.notify.owner.trialEndedBody, { business: biz.name })}
        </p>
      ) : null}
      {ready ? null : (
        <section
          aria-labelledby="setup-card"
          className="rounded-card border-gold bg-gold-lt mb-6 flex flex-wrap items-center justify-between gap-4 border p-6"
        >
          <div className="min-w-0">
            <h2 id="setup-card" className="mb-1 text-xl">
              {t.setup.dashboardCard.title}
            </h2>
            <p className="text-ink-2">{t.setup.dashboardCard.body}</p>
          </div>
          <Link
            href="/admin/setup"
            className="bg-gold text-on-gold rounded-control inline-flex min-h-11 items-center px-4 font-semibold hover:brightness-95"
          >
            {t.setup.dashboardCard.cta}
          </Link>
        </section>
      )}
      <DashboardPanels />
    </>
  );
}
