import { en } from '@appointly/shared/copy';
import type { ReactNode } from 'react';

import { SiteFooter } from '@/components/marketing/SiteFooter';
import { SiteHeader } from '@/components/marketing/SiteHeader';

/** Public marketing and legal pages. */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-gold text-on-gold rounded-control sr-only z-50 px-4 py-2 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {en.shell.skipToContent}
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
