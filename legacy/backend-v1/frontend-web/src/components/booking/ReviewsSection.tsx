// src/components/booking/ReviewsSection.tsx
import { Star } from 'lucide-react';

interface Props {
  businessId:   string;
  rating:       number;
  totalReviews: number;
}

// Static mock reviews for display — real reviews come from DB in production
const mockSentiments = [
  { initials: 'JM', name: 'James M.', rating: 5, comment: 'Absolutely brilliant service. Booked through the app and everything was seamless. Will definitely be back.', date: '2 weeks ago' },
  { initials: 'SR', name: 'Sophie R.', rating: 5, comment: 'Super easy to book online. The time slot was exactly what I needed. Very professional.', date: '1 month ago' },
  { initials: 'TK', name: 'Tom K.', rating: 4, comment: 'Great experience overall. Quick to confirm my appointment and very accommodating.', date: '1 month ago' },
];

function StarRow({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1,2,3,4,5].map((i) => (
        <Star
          key={i}
          size={12}
          className={i <= rating ? 'fill-gold text-gold' : 'text-parchment fill-parchment'}
        />
      ))}
    </div>
  );
}

export default function ReviewsSection({ rating, totalReviews }: Props) {
  if (totalReviews === 0) return null;

  return (
    <section className="bg-ink py-16 md:py-20 grain-overlay">
      <div className="max-w-3xl mx-auto px-5">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 bg-gold/10 border border-gold/20 rounded-full px-4 py-1.5 mb-4">
            <Star size={13} className="fill-gold text-gold" />
            <span className="text-xs font-mono text-gold-light uppercase tracking-wider">Customer reviews</span>
          </div>
          <div className="flex items-end justify-center gap-3">
            <span className="font-display text-6xl font-bold text-canvas">{rating.toFixed(1)}</span>
            <div className="mb-2">
              <StarRow rating={Math.round(rating)} />
              <p className="text-mist text-sm font-body mt-1">{totalReviews} reviews</p>
            </div>
          </div>
        </div>

        {/* Review cards */}
        <div className="grid gap-4 md:grid-cols-3">
          {mockSentiments.map((review, i) => (
            <div
              key={i}
              className="bg-slate/60 border border-white/5 rounded-2xl p-5 backdrop-blur-sm"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-9 h-9 rounded-xl bg-gold/20 flex items-center justify-center">
                  <span className="text-xs font-mono font-bold text-gold">{review.initials}</span>
                </div>
                <StarRow rating={review.rating} />
              </div>
              <p className="font-body text-mist-light text-sm leading-relaxed mb-3">
                "{review.comment}"
              </p>
              <div className="flex items-center justify-between">
                <span className="text-xs font-body font-medium text-canvas/70">{review.name}</span>
                <span className="text-xs font-mono text-mist/40">{review.date}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
