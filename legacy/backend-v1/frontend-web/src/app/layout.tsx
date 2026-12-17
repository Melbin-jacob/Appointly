// src/app/layout.tsx
import type { Metadata } from 'next';
import '../styles/globals.css';

export const metadata: Metadata = {
  title:       'Appointly — Book Your Appointment',
  description: 'Simple, beautiful appointment booking for local businesses.',
  openGraph: {
    type:  'website',
    title: 'Appointly',
    description: 'Book appointments with your favourite local businesses.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen bg-canvas antialiased">
        {children}
      </body>
    </html>
  );
}
