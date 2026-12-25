'use client';

import { BRAND } from '@appointly/shared';
import type { ReactNode } from 'react';

import { LanguagePicker } from '@/components/ui/LanguagePicker';
import { useCopy } from '@/lib/i18n/client';

import { type ActiveBusiness, ActiveBusinessProvider } from './ActiveBusiness';
import { LiveUpdates } from './LiveUpdates';

/** Staff portal layout: a slim header (product, business, sign out) over one centred column. */
export function StaffShell({ business, children }: { business: ActiveBusiness; children: ReactNode }) {
  const t = useCopy();
  return (
    <ActiveBusinessProvider value={business}>
      <LiveUpdates />
      <a
        href="#main"
        className="bg-gold text-on-gold rounded-control sr-only z-50 px-4 py-2 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t.shell.skipToContent}
      </a>
      <header className="border-border bg-paper/90 sticky top-0 z-20 flex min-h-14 items-center gap-3 border-b px-4 backdrop-blur sm:px-8">
        <p className="text-gold-text font-heading shrink-0 text-lg">{BRAND.name}</p>
        <p className="min-w-0 flex-1 truncate font-semibold">{business.name}</p>
        <LanguagePicker hideLabel />
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="rounded-control border-border bg-card hover:bg-paper min-h-11 border px-4"
          >
            {t.auth.signOut}
          </button>
        </form>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-4xl px-4 py-6 focus:outline-none sm:px-8">
        {children}
      </main>
    </ActiveBusinessProvider>
  );
}
