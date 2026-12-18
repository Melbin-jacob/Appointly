import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { SetupSteps } from './SetupSteps';

export const metadata: Metadata = { title: en.setup.title };

/** Onboarding wizard after the business exists: hours → services → team → share. Every step is optional. */
export default function SetupLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl">{en.setup.title}</h1>
        <Link href="/admin" className="text-ink-2 underline">
          {en.setup.skipAll}
        </Link>
      </div>
      <SetupSteps />
      {children}
    </div>
  );
}
