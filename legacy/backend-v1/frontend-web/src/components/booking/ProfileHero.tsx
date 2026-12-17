'use client';
// src/components/booking/ProfileHero.tsx
import Image from 'next/image';
import { MapPin, Phone, Star, ExternalLink } from 'lucide-react';
import { motion } from 'framer-motion';

interface Business {
  id:              string;
  business_name:   string;
  address:         string;
  phone?:          string;
  description?:    string;
  logo_url?:       string;
  avg_rating:      number;
  total_reviews:   number;
  google_maps_link?: string;
  profile_slug:    string;
}

interface Props { business: Business }

const fadeUp = {
  hidden:  { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.6, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] },
  }),
};

function StarDisplay({ rating, total }: { rating: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-0.5">
        {[1,2,3,4,5].map((i) => (
          <Star
            key={i}
            size={14}
            className={i <= Math.round(rating) ? 'fill-gold text-gold' : 'text-mist/40'}
          />
        ))}
      </div>
      <span className="text-sm font-body font-medium text-ink/70">
        {rating > 0 ? `${rating.toFixed(1)} · ${total} ${total === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}
      </span>
    </div>
  );
}

export default function ProfileHero({ business }: Props) {
  return (
    <section className="relative overflow-hidden grain-overlay">
      {/* Background */}
      <div className="absolute inset-0 bg-ink" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(201,168,76,0.15),transparent)]" />
      {/* Decorative lines */}
      <div className="absolute inset-0 opacity-[0.04]"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, #C9A84C 0px, transparent 1px, transparent 60px)' }}
      />

      <div className="relative max-w-3xl mx-auto px-5 py-16 md:py-24">
        <motion.div
          initial="hidden"
          animate="visible"
          className="flex flex-col items-center text-center"
        >
          {/* Logo */}
          <motion.div custom={0} variants={fadeUp} className="mb-6">
            {business.logo_url ? (
              <div className="relative w-24 h-24 rounded-2xl overflow-hidden ring-2 ring-gold/30 shadow-gold">
                <Image src={business.logo_url} alt={business.business_name} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-24 h-24 rounded-2xl bg-gold/10 border border-gold/20 flex items-center justify-center">
                <span className="font-display text-3xl font-bold text-gold">
                  {business.business_name[0]}
                </span>
              </div>
            )}
          </motion.div>

          {/* Business name */}
          <motion.h1
            custom={1} variants={fadeUp}
            className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-canvas mb-2 leading-tight"
          >
            {business.business_name}
          </motion.h1>

          {/* Stars */}
          <motion.div custom={2} variants={fadeUp} className="mb-4 flex justify-center">
            <StarDisplay rating={business.avg_rating} total={business.total_reviews} />
          </motion.div>

          {/* Description */}
          {business.description && (
            <motion.p
              custom={3} variants={fadeUp}
              className="font-body text-mist-light text-base leading-relaxed max-w-md mb-6"
            >
              {business.description}
            </motion.p>
          )}

          {/* Meta info row */}
          <motion.div
            custom={4} variants={fadeUp}
            className="flex flex-wrap justify-center gap-4 text-sm"
          >
            {business.address && (
              <a
                href={business.google_maps_link || `https://maps.google.com/?q=${encodeURIComponent(business.address)}`}
                target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-mist hover:text-gold-light transition-colors group"
              >
                <MapPin size={14} className="text-gold group-hover:scale-110 transition-transform" />
                <span className="font-body">{business.address}</span>
                <ExternalLink size={11} className="opacity-50" />
              </a>
            )}
            {business.phone && (
              <a
                href={`tel:${business.phone}`}
                className="flex items-center gap-1.5 text-mist hover:text-gold-light transition-colors"
              >
                <Phone size={14} className="text-gold" />
                <span className="font-body">{business.phone}</span>
              </a>
            )}
          </motion.div>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 0.8 }}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1"
        >
          <span className="text-xs text-mist/40 font-mono uppercase tracking-widest">Book below</span>
          <div className="w-px h-8 bg-gradient-to-b from-gold/40 to-transparent" />
        </motion.div>
      </div>
    </section>
  );
}
