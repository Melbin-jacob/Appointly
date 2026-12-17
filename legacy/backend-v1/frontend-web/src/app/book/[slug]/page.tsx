// src/app/book/[slug]/page.tsx
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getBusinessProfile } from '@/lib/api';
import ProfileHero    from '@/components/booking/ProfileHero';
import BookingSection from '@/components/booking/BookingSection';
import ReviewsSection from '@/components/booking/ReviewsSection';
import PricingSection from '@/components/booking/PricingSection';
import Footer         from '@/components/layout/Footer';

interface Props { params: { slug: string } }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const business = await getBusinessProfile(params.slug);
  if (!business) return { title: 'Business not found' };
  return {
    title:       `Book at ${business.business_name} — Appointly`,
    description: business.description || `Book your appointment at ${business.business_name}.`,
    openGraph: {
      title:       `${business.business_name} — Book an Appointment`,
      description: business.description || `Book your appointment online.`,
      images:      business.logo_url ? [business.logo_url] : [],
    },
  };
}

export default async function BookingPage({ params }: Props) {
  const business = await getBusinessProfile(params.slug);
  if (!business) notFound();

  return (
    <main className="min-h-screen bg-canvas">
      {/* Hero / Profile Section */}
      <ProfileHero business={business} />

      {/* Booking Form */}
      <BookingSection business={business} />

      {/* Optional Pricing Tab */}
      {business.show_pricing_tab && business.pricing_info && (
        <PricingSection pricingInfo={business.pricing_info} />
      )}

      {/* Reviews */}
      <ReviewsSection businessId={business.id} rating={business.avg_rating} totalReviews={business.total_reviews} />

      <Footer businessName={business.business_name} />
    </main>
  );
}
