import { zonedParts } from '@appointly/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { publicEnv } from '@/lib/public-env';
import { loadPublicBusiness } from '@/server/public-business';

import { BookingFlow } from './BookingFlow';
import { BusinessHeader } from './BusinessHeader';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const pub = await loadPublicBusiness((await params).slug);
  if (!pub) return { title: 'Not found', robots: { index: false } };
  return {
    title: `Book with ${pub.business.name}`,
    description: pub.business.description ?? `Book an appointment with ${pub.business.name} online.`,
  };
}

/** `/book/[slug]` (PRD §2.3 B): anyone can request a booking; the business is loaded on the server. */
export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pub = await loadPublicBusiness(slug);
  if (!pub) notFound();
  const today = zonedParts(new Date(), pub.business.timezone).date;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:py-10">
      <BusinessHeader pub={pub} />
      <BookingFlow
        pub={pub}
        today={today}
        turnstileSiteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null}
      />
    </main>
  );
}
