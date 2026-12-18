import '@fontsource-variable/dm-sans';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import './globals.css';

import { BRAND } from '@appointly/shared';
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';

import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
  description: 'Appointment booking for barbers, salons, vets and workshops.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f4f0' },
    { media: '(prefers-color-scheme: dark)', color: '#16161e' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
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
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
