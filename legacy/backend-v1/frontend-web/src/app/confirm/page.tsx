'use client';
// src/app/confirm/page.tsx
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { motion } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import { CheckCircle, Calendar, Clock, Mail, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

function ConfirmContent() {
  const params       = useSearchParams();
  const businessName = params.get('business') || 'the business';
  const timeStr      = params.get('time') || '';
  const name         = params.get('name') || 'there';

  let formattedDate = '';
  let formattedTime = '';
  if (timeStr) {
    try {
      const dt  = parseISO(timeStr);
      formattedDate = format(dt, 'EEEE, MMMM d yyyy');
      formattedTime = format(dt, 'h:mm a');
    } catch {}
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center px-5 py-16">
      {/* Background */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(201,168,76,0.08),transparent)] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-md w-full"
      >
        {/* Success icon */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.3, type: 'spring', stiffness: 200, damping: 15 }}
            className="inline-flex w-20 h-20 items-center justify-center bg-sage/10 border-2 border-sage/30 rounded-full mb-5"
          >
            <CheckCircle className="w-10 h-10 text-sage" />
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
            className="font-display text-3xl md:text-4xl font-bold text-ink mb-2"
          >
            You're all set, {name.split(' ')[0]}!
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
            className="font-body text-mist text-base"
          >
            Your booking request has been sent to{' '}
            <span className="font-semibold text-ink">{businessName}</span>.
            They'll confirm it shortly.
          </motion.p>
        </div>

        {/* Booking summary card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55, duration: 0.5 }}
          className="bg-white rounded-3xl border border-parchment shadow-luxury p-6 mb-6"
        >
          <p className="text-xs font-mono text-gold uppercase tracking-widest mb-4">Booking summary</p>

          <div className="space-y-3">
            {formattedDate && (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center flex-shrink-0">
                  <Calendar size={14} className="text-gold" />
                </div>
                <div>
                  <p className="text-xs font-mono text-mist/60 uppercase tracking-wider">Date</p>
                  <p className="font-body font-semibold text-ink">{formattedDate}</p>
                </div>
              </div>
            )}

            {formattedTime && (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center flex-shrink-0">
                  <Clock size={14} className="text-gold" />
                </div>
                <div>
                  <p className="text-xs font-mono text-mist/60 uppercase tracking-wider">Time</p>
                  <p className="font-body font-semibold text-ink">{formattedTime}</p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center flex-shrink-0">
                <Mail size={14} className="text-gold" />
              </div>
              <div>
                <p className="text-xs font-mono text-mist/60 uppercase tracking-wider">Confirmation</p>
                <p className="font-body font-semibold text-ink">Check your email inbox</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* What happens next */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65, duration: 0.5 }}
          className="bg-ink rounded-2xl p-5 mb-6"
        >
          <p className="text-xs font-mono text-gold uppercase tracking-widest mb-3">What happens next</p>
          <div className="space-y-2">
            {[
              `${businessName} reviews your request`,
              'You receive an email confirmation',
              'Show up at your scheduled time',
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-5 h-5 rounded-full border border-gold/40 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-[10px] font-mono text-gold">{i + 1}</span>
                </div>
                <p className="font-body text-mist-light text-sm">{step}</p>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-center"
        >
          <Link
            href={`/book/`}
            className="inline-flex items-center gap-2 text-sm font-body text-mist hover:text-gold transition-colors"
          >
            <ArrowLeft size={14} />
            Back to booking page
          </Link>
        </motion.div>
      </motion.div>
    </main>
  );
}

export default function ConfirmPage() {
  return (
    <Suspense>
      <ConfirmContent />
    </Suspense>
  );
}
