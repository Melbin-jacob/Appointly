// src/app/page.tsx — Appointly Marketing Landing Page
import Link from 'next/link';
import { Calendar, Bell, Star, CreditCard, Shield, Zap } from 'lucide-react';

const features = [
  { icon: Calendar,    title: 'Beautiful booking pages',    desc: 'Each business gets a premium profile with a shareable booking link. Works perfectly on any device.' },
  { icon: Bell,        title: 'Instant push notifications', desc: 'New booking? You get notified instantly on your phone or tablet. Accept or decline with one tap.' },
  { icon: Star,        title: 'Customer reviews',           desc: 'Build trust with star ratings from your customers. Showcase your reputation on your profile.' },
  { icon: CreditCard,  title: '30 days free',               desc: 'Try everything free for 30 days. Then just $1/day — less than your morning coffee.' },
  { icon: Shield,      title: 'Secure by design',           desc: 'Bank-grade encryption, JWT auth, separate customer data isolation. Your data stays yours.' },
  { icon: Zap,         title: 'Google Maps ready',          desc: 'Paste your booking link directly into Google Maps so customers find you and book instantly.' },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-canvas overflow-x-hidden">

      {/* Nav */}
      <nav className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-ink rounded-lg flex items-center justify-center">
            <Calendar size={16} className="text-gold" />
          </div>
          <span className="font-display text-xl font-bold text-ink">Appointly</span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="#features" className="text-sm font-body text-mist hover:text-ink transition-colors hidden sm:block">
            Features
          </Link>
          <Link href="#pricing" className="text-sm font-body text-mist hover:text-ink transition-colors hidden sm:block">
            Pricing
          </Link>
          <Link
            href="/book/demo"
            className="text-sm font-body font-medium bg-ink text-canvas px-4 py-2 rounded-xl hover:bg-slate transition-colors"
          >
            See demo →
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative max-w-5xl mx-auto px-6 pt-16 pb-24 text-center">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(201,168,76,0.1),transparent)] pointer-events-none" />

        <div className="inline-flex items-center gap-2 bg-gold/10 border border-gold/20 rounded-full px-4 py-1.5 mb-7">
          <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse" />
          <span className="text-xs font-mono text-gold-dark uppercase tracking-wider">30-day free trial — no credit card</span>
        </div>

        <h1 className="font-display text-5xl md:text-6xl lg:text-7xl font-bold text-ink leading-[1.08] mb-6">
          Appointment booking
          <br />
          <em className="text-shimmer not-italic">your customers love</em>
        </h1>

        <p className="font-body text-lg text-mist max-w-xl mx-auto mb-10 leading-relaxed">
          Give your small business a beautiful booking page. Customers book online,
          you get notified, and you confirm with one tap.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/register" className="btn-gold inline-block text-base px-10 py-4">
            Start free trial →
          </Link>
          <Link href="/book/demo" className="btn-outline inline-block text-base px-8 py-4">
            See live demo
          </Link>
        </div>

        <p className="text-xs font-body text-mist/60 mt-5">
          Works for salons, barbershops, clinics, gyms, tattoo studios and more
        </p>
      </section>

      {/* Features */}
      <section id="features" className="bg-ink py-20 grain-overlay">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-14">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-canvas mb-3">
              Everything you need, nothing you don't
            </h2>
            <p className="font-body text-mist max-w-md mx-auto">
              Built for small business owners who want to spend less time on admin and more time with customers.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {features.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="bg-slate/60 border border-white/5 rounded-2xl p-6 hover:border-gold/20 transition-all duration-300 group"
              >
                <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center mb-4 group-hover:bg-gold/20 transition-colors">
                  <Icon size={18} className="text-gold" />
                </div>
                <h3 className="font-display text-lg font-semibold text-canvas mb-2">{title}</h3>
                <p className="font-body text-mist text-sm leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="max-w-3xl mx-auto px-6 py-20 text-center">
        <h2 className="font-display text-3xl md:text-4xl font-bold text-ink mb-3">
          Simple pricing
        </h2>
        <p className="font-body text-mist mb-10">One plan. Everything included.</p>

        <div className="bg-ink rounded-3xl p-8 md:p-12 grain-overlay relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gold/5 rounded-full -translate-y-32 translate-x-32 blur-3xl" />
          <div className="relative">
            <div className="inline-block bg-sage/20 border border-sage/30 text-sage text-xs font-mono uppercase tracking-wider rounded-full px-3 py-1 mb-6">
              30 days free, then:
            </div>
            <div className="flex items-end justify-center gap-2 mb-2">
              <span className="font-display text-7xl font-bold text-canvas">$1</span>
              <span className="font-body text-mist mb-3 text-lg">/day</span>
            </div>
            <p className="font-body text-mist mb-8">Billed monthly (~$30/month). Cancel anytime.</p>

            <div className="grid grid-cols-2 gap-3 text-left mb-10 max-w-sm mx-auto">
              {[
                'Unlimited slots',
                'Push notifications',
                'Email confirmations',
                'Customer reviews',
                'Booking profile page',
                'Google Maps link',
                'Pricing tab',
                'Priority support',
              ].map((f) => (
                <div key={f} className="flex items-center gap-2">
                  <div className="w-4 h-4 rounded-full bg-gold/20 flex items-center justify-center flex-shrink-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-gold" />
                  </div>
                  <span className="font-body text-mist-light text-sm">{f}</span>
                </div>
              ))}
            </div>

            <Link href="/register" className="btn-gold inline-block text-base px-12 py-4">
              Start 30-day free trial →
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-parchment py-8">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-gold" />
            <span className="font-display font-bold text-ink text-sm">Appointly</span>
            <span className="text-mist/40 text-xs font-body">© {new Date().getFullYear()}</span>
          </div>
          <div className="flex gap-5">
            {['Privacy', 'Terms', 'Support'].map((l) => (
              <a key={l} href={`/${l.toLowerCase()}`} className="text-xs font-body text-mist hover:text-ink transition-colors">{l}</a>
            ))}
          </div>
        </div>
      </footer>
    </main>
  );
}
