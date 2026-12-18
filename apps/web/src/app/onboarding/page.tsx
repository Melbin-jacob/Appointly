import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getSessionContext } from '@/server/session';

import { OnboardingForm } from './onboarding-form';

export const metadata: Metadata = { title: 'Set up your business' };

export default async function OnboardingPage() {
  const session = await getSessionContext();
  if (!session) redirect('/login?next=/onboarding');
  if (session.memberships.some((m) => m.role === 'owner')) redirect('/admin');
  return <OnboardingForm />;
}
