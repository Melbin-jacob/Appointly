import Link from 'next/link';

import { LanguagePicker } from '@/components/ui/LanguagePicker';
import { getServerCopy } from '@/lib/i18n/server';
import { site } from '@/lib/site';

/** Booking pages: how we handle the visitor's information (a new tab inside the widget), and the language menu. */
export async function PrivacyLink({ embedded = false }: { embedded?: boolean }) {
  const t = await getServerCopy();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-ink-3 text-xs">
        <Link
          href="/legal/privacy"
          className="underline underline-offset-2"
          {...(embedded ? { target: '_blank', rel: 'noopener' } : {})}
        >
          {site(t.legal.bookingPrivacy, t.locale)}
        </Link>
      </p>
      {/* A third-party iframe may not keep the cookie: the widget follows the visitor's browser language. */}
      {embedded ? null : <LanguagePicker hideLabel />}
    </div>
  );
}
