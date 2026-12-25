import type { Metadata } from 'next';

import { EmbedFrame } from '@/components/book/EmbedFrame';
import { PrivacyLink } from '@/components/book/PrivacyLink';
import { getServerCopy } from '@/lib/i18n/server';

import { ManageBooking } from './ManageBooking';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.book.manage.title, robots: { index: false } };
}

/**
 * `/book/[slug]/manage/[id]#<token>`: the link from booking emails. The manage token stays in the URL
 * fragment (never sent to the server or its logs); the page posts it to the API.
 */
export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ embed?: string }>;
}) {
  const [{ slug, id }, { embed }] = await Promise.all([params, searchParams]);
  const embedded = embed === '1';
  const page = (
    <main
      className={`mx-auto flex w-full max-w-xl flex-col gap-6 px-4 ${embedded ? 'pt-14 pb-6' : 'min-h-dvh py-6 sm:py-10'}`}
    >
      <ManageBooking slug={slug} id={id} embedded={embedded} />
      <PrivacyLink embedded={embedded} />
    </main>
  );
  return embedded ? <EmbedFrame>{page}</EmbedFrame> : page;
}
