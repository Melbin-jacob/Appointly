import { BRAND } from '@appointly/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { LanguagePicker } from '@/components/ui/LanguagePicker';

/** Centered card used by every auth screen; works at 400px with ≥16px gutters. */
export function AuthCard({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="font-heading text-gold-text mb-6 block text-center text-2xl font-bold">
          {BRAND.name}
        </Link>
        <section className="rounded-card bg-card shadow-card border-border border p-6">
          <h1 className="mb-4 text-2xl">{title}</h1>
          {children}
        </section>
        {footer ? (
          <div className="text-ink-2 mt-4 flex flex-col items-center gap-2 text-center">{footer}</div>
        ) : null}
        <div className="mt-6 flex justify-center">
          <LanguagePicker />
        </div>
      </div>
    </main>
  );
}
