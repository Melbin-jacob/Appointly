import { BRAND } from '@appointly/shared';
import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-6 px-4 py-16">
      <p className="font-heading text-gold text-3xl font-bold">{BRAND.name}</p>
      <h1 className="text-4xl leading-tight">
        Bookings that go to the right person — and no-shows you see coming.
      </h1>
      <p className="text-ink-2 text-lg">
        Online booking, a staff portal and no-show protection for barbers, salons, vets and workshops. 14-day
        free trial.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/signup"
          className="rounded-control bg-gold text-on-gold inline-flex min-h-11 items-center px-5 font-semibold"
        >
          Start free trial
        </Link>
        <Link
          href="/login"
          className="rounded-control border-border bg-card inline-flex min-h-11 items-center border px-5 font-semibold"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
