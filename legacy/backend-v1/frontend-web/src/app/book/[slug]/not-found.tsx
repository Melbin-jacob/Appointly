// src/app/book/[slug]/not-found.tsx
import Link from 'next/link';
import { Calendar } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-5">
      <div className="text-center">
        <div className="w-20 h-20 rounded-2xl bg-parchment flex items-center justify-center mx-auto mb-6">
          <Calendar className="w-10 h-10 text-mist" />
        </div>
        <h1 className="font-display text-4xl font-bold text-ink mb-3">Business not found</h1>
        <p className="font-body text-mist mb-8">
          This booking page doesn't exist or may have been removed.
        </p>
        <Link href="/" className="btn-gold inline-block">
          Go to Appointly →
        </Link>
      </div>
    </main>
  );
}
