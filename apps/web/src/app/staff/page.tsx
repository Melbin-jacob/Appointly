import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { getSessionContext } from '@/server/session';

import { LivePortal } from './LivePortal';

export const metadata: Metadata = { title: en.portal.title };

export default async function StaffPortalPage() {
  const session = await getSessionContext();
  return <LivePortal email={session?.email ?? null} />;
}
