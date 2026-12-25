import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getServerCopy } from '@/lib/i18n/server';
import { getSessionContext } from '@/server/session';

import { OnboardingForm } from './onboarding-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.onboarding.title };
}

export default async function OnboardingPage() {
  const session = await getSessionContext();
  if (!session) redirect('/login?next=/onboarding');
  if (session.memberships.some((m) => m.role === 'owner')) redirect('/admin');
  return <OnboardingForm />;
}
