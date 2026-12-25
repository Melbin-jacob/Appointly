import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { getServerCopy } from '@/lib/i18n/server';

import { SetupSteps } from './SetupSteps';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.setup.title };
}

/** Onboarding wizard after the business exists: hours → services → team → share. Every step is optional. */
export default async function SetupLayout({ children }: { children: ReactNode }) {
  const t = await getServerCopy();
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl">{t.setup.title}</h1>
        <Link href="/admin" className="text-ink-2 underline">
          {t.setup.skipAll}
        </Link>
      </div>
      <SetupSteps />
      {children}
    </div>
  );
}
