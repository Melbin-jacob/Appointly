import { uuidSchema } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ClientDetail } from './ClientDetail';

export const metadata: Metadata = { title: en.clients.title };

/** One client: contact, reliability, tags, online-booking block, notes and recent bookings. */
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  return <ClientDetail id={id} />;
}
