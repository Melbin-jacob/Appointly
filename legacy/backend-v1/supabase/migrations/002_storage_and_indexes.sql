-- ============================================================
-- APPOINTLY — Migration 002: Storage & Indexes
-- Run after 001_initial_schema.sql
-- ============================================================

-- ── Supabase Storage: business logos ─────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-logos',
  'business-logos',
  TRUE,
  5242880,
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
) ON CONFLICT DO NOTHING;

CREATE POLICY "Owner can upload logo"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'business-logos'
  AND (storage.foldername(name))[1] IN (
    SELECT id::text FROM vendors.businesses WHERE owner_id = auth.uid()
  )
);

CREATE POLICY "Public can view logos"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'business-logos');

CREATE POLICY "Owner can update logo"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'business-logos'
  AND (storage.foldername(name))[1] IN (
    SELECT id::text FROM vendors.businesses WHERE owner_id = auth.uid()
  )
);

-- ── Public profile function ───────────────────────────────────
CREATE OR REPLACE FUNCTION get_public_business_profile(slug TEXT)
RETURNS TABLE (
  id UUID, business_name TEXT, address TEXT, phone TEXT,
  description TEXT, logo_url TEXT, avg_rating NUMERIC,
  total_reviews INTEGER, show_pricing_tab BOOLEAN,
  pricing_info TEXT, google_maps_link TEXT, profile_slug TEXT
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = vendors AS $$
BEGIN
  RETURN QUERY
  SELECT b.id, b.business_name, b.address, b.phone, b.description,
         b.logo_url, b.avg_rating, b.total_reviews,
         b.show_pricing_tab, b.pricing_info, b.google_maps_link, b.profile_slug
  FROM vendors.businesses b
  WHERE b.profile_slug = slug
    AND b.is_active = TRUE
    AND b.subscription_status NOT IN ('restricted','canceled');
END;
$$;

-- ── Masked reviews function ───────────────────────────────────
CREATE OR REPLACE FUNCTION get_business_reviews(p_business_id UUID, p_limit INTEGER DEFAULT 20)
RETURNS TABLE (
  id UUID, rating INTEGER, comment TEXT,
  customer_name TEXT, created_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = customers AS $$
BEGIN
  RETURN QUERY
  SELECT r.id, r.rating, r.comment,
    SPLIT_PART(c.name,' ',1) || ' ' || SUBSTRING(SPLIT_PART(c.name,' ',2),1,1) || '.' AS customer_name,
    r.created_at
  FROM customers.reviews r
  JOIN customers.customers c ON c.id = r.customer_id
  WHERE r.business_id = p_business_id
  ORDER BY r.created_at DESC
  LIMIT p_limit;
END;
$$;
