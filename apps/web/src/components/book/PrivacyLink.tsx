import { en } from '@appointly/shared/copy';
import Link from 'next/link';

import { site } from '@/lib/site';

/** Booking pages: how we handle the visitor's information. Inside the widget it opens a new tab. */
export function PrivacyLink({ embedded = false }: { embedded?: boolean }) {
  return (
    <p className="text-ink-3 text-xs">
      <Link
        href="/legal/privacy"
        className="underline underline-offset-2"
        {...(embedded ? { target: '_blank', rel: 'noopener' } : {})}
      >
        {site(en.legal.bookingPrivacy)}
      </Link>
    </p>
  );
}
