import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';
import { getSessionContext } from '@/server/session';

import { JoinFlow } from './JoinFlow';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.join.metaTitle, robots: { index: false } };
}

/**
 * `/join/[token]` (PRD §2.3 C): public, so the invitation can be checked before sign-in. The token stays
 * client-side and goes to the API in a POST body; the page itself never reads the invite.
 */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, session] = await Promise.all([params, getSessionContext()]);
  return (
    <main className="flex min-h-dvh justify-center px-4 py-10">
      <div className="w-full max-w-xl">
        <JoinFlow token={token} signedIn={session !== null} accountEmail={session?.email ?? null} />
      </div>
    </main>
  );
}
