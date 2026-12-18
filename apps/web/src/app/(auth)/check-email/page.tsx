import { en, format } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { AuthCard } from '@/components/auth-card';

export const metadata: Metadata = { title: 'Check your email' };

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
  return (
    <AuthCard title={en.auth.checkEmailTitle}>
      <p className="text-ink-2">
        {format(en.auth.checkEmailBody, { email: email?.slice(0, 254) ?? 'your inbox' })}
      </p>
    </AuthCard>
  );
}
