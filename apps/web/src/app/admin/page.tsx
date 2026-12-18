import { BRAND } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getSessionContext } from '@/server/session';

export const metadata: Metadata = { title: en.dashboard.title };

function fmtDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

/** Phase 1: empty dashboard shell. Panels arrive in Phase 3. */
export default async function AdminPage() {
  const session = await getSessionContext();
  if (!session) redirect('/login?next=/admin');
  if (!session.business || !session.active) {
    if (session.memberships.length === 0) redirect('/onboarding');
  }
  const biz = session.business;

  return (
    <div className="flex min-h-dvh">
      <aside className="bg-sidebar-bg hidden w-[var(--sidebar-w)] shrink-0 flex-col p-4 text-white min-[681px]:flex">
        <p className="font-heading text-gold text-xl font-bold">{BRAND.name}</p>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl">{en.dashboard.title}</h1>
            {biz ? <p className="text-ink-2 [overflow-wrap:anywhere]">{biz.name}</p> : null}
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="rounded-control border-border bg-card min-h-11 border px-4">
              {en.auth.signOut}
            </button>
          </form>
        </header>
        {biz ? (
          <section className="rounded-card border-border bg-card shadow-card border p-6">
            <h2 className="mb-2 text-xl">{en.dashboard.emptyTitle}</h2>
            <p className="text-ink-2">{en.dashboard.emptyBody}</p>
            {biz.subscriptionStatus === 'trialing' && biz.trialEndsAt ? (
              <p className="bg-gold-lt text-ink-2 rounded-control mt-4 inline-block px-3 py-1">
                {format(en.dashboard.trialEnds, { date: fmtDate(biz.trialEndsAt, biz.timezone) })}
              </p>
            ) : null}
          </section>
        ) : (
          <p className="text-ink-2">{en.dashboard.noBusiness}</p>
        )}
      </main>
    </div>
  );
}
