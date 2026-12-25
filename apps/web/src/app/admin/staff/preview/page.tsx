import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { PreviewPortal } from './PreviewPortal';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.portal.preview.title };
}

/** Owner-only: the staff portal with sample data (Devon K.); nothing is saved. */
export default function PreviewPortalPage() {
  return <PreviewPortal />;
}
