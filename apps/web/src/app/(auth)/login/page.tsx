import type { Metadata } from 'next';
import { Suspense } from 'react';

import { getServerCopy } from '@/lib/i18n/server';

import { LoginForm } from './login-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.auth.signInTitle };
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
