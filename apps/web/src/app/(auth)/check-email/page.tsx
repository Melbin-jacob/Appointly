import { format } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { AuthCard } from '@/components/auth-card';
import { getServerCopy } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.auth.checkEmailTitle };
}

export default async function CheckEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const t = await getServerCopy();
  const { email } = await searchParams;
  return (
    <AuthCard title={t.auth.checkEmailTitle}>
      <p className="text-ink-2">
        {format(t.auth.checkEmailBody, { email: email?.slice(0, 254) ?? t.auth.yourInbox })}
      </p>
    </AuthCard>
  );
}
