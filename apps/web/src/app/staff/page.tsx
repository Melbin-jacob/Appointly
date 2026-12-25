import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';
import { getSessionContext } from '@/server/session';

import { LivePortal } from './LivePortal';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.portal.title };
}

export default async function StaffPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const [session, { welcome }] = await Promise.all([getSessionContext(), searchParams]);
  return <LivePortal email={session?.email ?? null} welcome={welcome === '1'} />;
}
