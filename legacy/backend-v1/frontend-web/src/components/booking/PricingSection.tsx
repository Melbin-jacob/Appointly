// src/components/booking/PricingSection.tsx
import { Tag } from 'lucide-react';

export default function PricingSection({ pricingInfo }: { pricingInfo: string }) {
  // Parse simple line-by-line pricing
  const lines = pricingInfo.split('\n').filter(Boolean);

  return (
    <section className="max-w-3xl mx-auto px-5 py-12">
      <div className="bg-white border border-parchment rounded-3xl shadow-luxury p-6 md:p-8">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-9 h-9 rounded-xl bg-gold/10 flex items-center justify-center">
            <Tag size={16} className="text-gold" />
          </div>
          <h2 className="font-display text-2xl font-bold text-ink">Pricing</h2>
        </div>
        <div className="divide-y divide-parchment">
          {lines.map((line, i) => {
            // Try to split "Service name $price" or "Service name — $price"
            const match = line.match(/^(.+?)[\s—–-]+(\$[\d.,]+.*)$/);
            if (match) {
              return (
                <div key={i} className="flex items-center justify-between py-3">
                  <span className="font-body text-ink/80">{match[1].trim()}</span>
                  <span className="font-mono font-semibold text-gold-dark">{match[2].trim()}</span>
                </div>
              );
            }
            return (
              <div key={i} className="py-2">
                <span className="font-body text-ink/70 text-sm">{line}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
