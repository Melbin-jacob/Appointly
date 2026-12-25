import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { getSessionContext } from '@/server/session';

import { LivePortal } from './LivePortal';

export const metadata: Metadata = { title: en.portal.title };

export default async function StaffPortalPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const [session, { welcome }] = await Promise.all([getSessionContext(), searchParams]);
  return <LivePortal email={session?.email ?? null} welcome={welcome === '1'} />;
}
