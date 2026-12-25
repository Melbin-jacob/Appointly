import '@fontsource-variable/dm-sans';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import './globals.css';

import { BRAND, dirFor } from '@appointly/shared';
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';

import { getLocale, getServerCopy } from '@/lib/i18n/server';

import { Providers } from './providers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return {
    title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
    description: t.marketing.landing.heroBody,
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f4f0' },
    { media: '(prefers-color-scheme: dark)', color: '#16161e' },
  ],
};

/** Language and direction follow the request's locale (D-19): saved choice, else the browser's. */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  // The legal documents are rendered on the server; keep them out of every page's payload.
  const {
    legal: { pages: _pages, ...legal },
    ...rest
  } = await getServerCopy();
  return (
    <html
      lang={locale}
      dir={dirFor(locale)}
      // public/theme-init.js may set data-theme before React hydrates.
      suppressHydrationWarning
      style={{
        ['--font-dm-sans' as string]: "'DM Sans Variable'",
        ['--font-playfair' as string]: "'Playfair Display'",
      }}
    >
      <head>
        <Script src="/theme-init.js" strategy="beforeInteractive" />
      </head>
      <body className="bg-paper text-ink min-h-dvh antialiased">
        <Providers copy={{ ...rest, legal }}>{children}</Providers>
      </body>
    </html>
  );
}
