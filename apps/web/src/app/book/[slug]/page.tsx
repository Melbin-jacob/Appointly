import { zonedParts } from '@appointly/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { EmbedFrame } from '@/components/book/EmbedFrame';
import { PrivacyLink } from '@/components/book/PrivacyLink';
import { offerStart } from '@/lib/book/helpers';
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
export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ embed?: string; service?: string; date?: string; staff?: string }>;
}) {
  const [{ slug }, { embed, ...offer }] = await Promise.all([params, searchParams]);
  const embedded = embed === '1';
  const pub = await loadPublicBusiness(slug);
  if (!pub) notFound();
  const today = zonedParts(new Date(), pub.business.timezone).date;
  const page = (
    <main
      className={`mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 ${embedded ? 'pt-14 pb-6' : 'min-h-dvh py-6 sm:py-10'}`}
    >
      <BusinessHeader pub={pub} />
      <BookingFlow
        pub={pub}
        today={today}
        start={offerStart(pub, offer, today)}
        embedded={embedded}
        turnstileSiteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? null}
      />
      <PrivacyLink embedded={embedded} />
    </main>
  );
  return embedded ? <EmbedFrame>{page}</EmbedFrame> : page;
}
