import type { Metadata } from 'next';
import { Suspense } from 'react';

import { getServerCopy } from '@/lib/i18n/server';

import { SignupForm } from './signup-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.auth.signUpTitle };
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
