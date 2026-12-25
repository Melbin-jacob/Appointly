import type { Metadata } from 'next';

import { ManageBooking } from './ManageBooking';

export const metadata: Metadata = { title: 'Your booking', robots: { index: false } };

/**
 * `/book/[slug]/manage/[id]#<token>`: the link from booking emails. The manage token stays in the URL
 * fragment (never sent to the server or its logs); the page posts it to the API.
 */
export default async function ManagePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6 sm:py-10">
      <ManageBooking slug={slug} id={id} />
    </main>
  );
}
