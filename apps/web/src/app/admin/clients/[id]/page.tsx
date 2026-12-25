import { uuidSchema } from '@appointly/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { getServerCopy } from '@/lib/i18n/server';

import { ClientDetail } from './ClientDetail';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.clients.title };
}

/** One client: contact, reliability, tags, online-booking block, notes and recent bookings. */
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  return <ClientDetail id={id} />;
}
