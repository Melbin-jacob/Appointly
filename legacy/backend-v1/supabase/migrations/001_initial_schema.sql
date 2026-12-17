-- ============================================================
-- APPOINTLY — Migration 001: Initial Schema
-- Run this first in Supabase SQL editor
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS vendors;
CREATE SCHEMA IF NOT EXISTS customers;

-- ── vendors.businesses ───────────────────────────────────────
CREATE TABLE vendors.businesses (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username            TEXT UNIQUE NOT NULL,
  business_name       TEXT NOT NULL,
  address             TEXT NOT NULL,
  phone               TEXT,
  email               TEXT NOT NULL,
  logo_url            TEXT,
  description         TEXT,
  avg_rating          NUMERIC(2,1) DEFAULT 0.0,
  total_reviews       INTEGER DEFAULT 0,
  show_pricing_tab    BOOLEAN DEFAULT FALSE,
  pricing_info        TEXT,
  google_maps_link    TEXT,
  profile_slug        TEXT UNIQUE NOT NULL,
  is_active           BOOLEAN DEFAULT TRUE,
  stripe_customer_id  TEXT,
  trial_ends_at       TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 days'),
  subscription_status TEXT DEFAULT 'trialing'
                      CHECK (subscription_status IN ('trialing','active','past_due','canceled','restricted')),
  sms_enabled         BOOLEAN DEFAULT FALSE,
  sms_enabled_at      TIMESTAMPTZ,
  sms_enabled_by      TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ── vendors.staff ─────────────────────────────────────────────
CREATE TABLE vendors.staff (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id      UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  owner_id         UUID REFERENCES auth.users(id),
  name             TEXT NOT NULL,
  role             TEXT DEFAULT 'staff',
  bio              TEXT,
  photo_url        TEXT,
  email            TEXT,
  phone            TEXT,
  permission_level INTEGER DEFAULT 1 CHECK (permission_level BETWEEN 1 AND 5),
  is_active        BOOLEAN DEFAULT TRUE,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- ── vendors.services ──────────────────────────────────────────
CREATE TABLE vendors.services (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id   UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  description   TEXT,
  duration_mins INTEGER NOT NULL DEFAULT 30,
  price         NUMERIC(10,2),
  currency      TEXT DEFAULT 'USD',
  category      TEXT,
  image_url     TEXT,
  is_active     BOOLEAN DEFAULT TRUE,
  display_order INTEGER DEFAULT 0,
  buffer_mins   INTEGER DEFAULT 0,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ── vendors.staff_services ────────────────────────────────────
CREATE TABLE vendors.staff_services (
  staff_id   UUID NOT NULL REFERENCES vendors.staff(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES vendors.services(id) ON DELETE CASCADE,
  PRIMARY KEY (staff_id, service_id)
);

-- ── vendors.time_slots ────────────────────────────────────────
CREATE TABLE vendors.time_slots (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id   UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  staff_id      UUID REFERENCES vendors.staff(id) ON DELETE SET NULL,
  service_id    UUID REFERENCES vendors.services(id) ON DELETE SET NULL,
  slot_datetime TIMESTAMPTZ NOT NULL,
  duration_mins INTEGER DEFAULT 30,
  is_booked     BOOLEAN DEFAULT FALSE,
  is_blocked    BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id, slot_datetime, staff_id)
);

-- ── vendors.subscriptions ─────────────────────────────────────
CREATE TABLE vendors.subscriptions (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id              UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  stripe_subscription_id   TEXT UNIQUE,
  stripe_payment_method_id TEXT,
  plan_status              TEXT DEFAULT 'trialing'
                           CHECK (plan_status IN ('trialing','active','past_due','canceled')),
  current_period_start     TIMESTAMPTZ,
  current_period_end       TIMESTAMPTZ,
  created_at               TIMESTAMPTZ DEFAULT NOW(),
  updated_at               TIMESTAMPTZ DEFAULT NOW()
);

-- ── vendors.notifications ─────────────────────────────────────
CREATE TABLE vendors.notifications (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id    UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  appointment_id UUID,
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  is_read        BOOLEAN DEFAULT FALSE,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── vendors.push_tokens ───────────────────────────────────────
CREATE TABLE vendors.push_tokens (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  expo_token  TEXT NOT NULL,
  device_type TEXT DEFAULT 'mobile',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id, expo_token)
);

-- ── vendors.cancellation_policy ───────────────────────────────
CREATE TABLE vendors.cancellation_policy (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id      UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  hours_notice     INTEGER DEFAULT 24,
  fee_type         TEXT DEFAULT 'none' CHECK (fee_type IN ('none','fixed','percentage')),
  fee_amount       NUMERIC(10,2),
  deposit_required BOOLEAN DEFAULT FALSE,
  deposit_amount   NUMERIC(10,2),
  deposit_type     TEXT DEFAULT 'fixed' CHECK (deposit_type IN ('fixed','percentage')),
  policy_text      TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id)
);

-- ── vendors.sms_audit ─────────────────────────────────────────
CREATE TABLE vendors.sms_audit (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  enabled     BOOLEAN NOT NULL,
  note        TEXT,
  changed_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── customers.customers ───────────────────────────────────────
CREATE TABLE customers.customers (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  email      TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_customers_email ON customers.customers(email);

-- ── customers.appointments ────────────────────────────────────
CREATE TABLE customers.appointments (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id    UUID NOT NULL,
  customer_id    UUID NOT NULL REFERENCES customers.customers(id),
  slot_id        UUID NOT NULL,
  staff_id       UUID,
  service_id     UUID,
  status         TEXT DEFAULT 'pending'
                 CHECK (status IN ('pending','accepted','declined','cancelled')),
  note           TEXT,
  owner_note     TEXT,
  email_sent     BOOLEAN DEFAULT FALSE,
  reminder_sent  BOOLEAN DEFAULT FALSE,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── customers.reviews ─────────────────────────────────────────
CREATE TABLE customers.reviews (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id    UUID NOT NULL,
  customer_id    UUID NOT NULL REFERENCES customers.customers(id),
  appointment_id UUID REFERENCES customers.appointments(id),
  rating         INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment        TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── customers.waitlist ────────────────────────────────────────
CREATE TABLE customers.waitlist (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id    UUID NOT NULL,
  customer_id    UUID NOT NULL REFERENCES customers.customers(id),
  service_id     UUID,
  staff_id       UUID,
  preferred_date DATE,
  date_end       DATE,
  preferred_time TEXT,
  note           TEXT,
  status         TEXT DEFAULT 'waiting'
                 CHECK (status IN ('waiting','notified','booked','expired')),
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── customers.client_notes ────────────────────────────────────
CREATE TABLE customers.client_notes (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id         UUID NOT NULL,
  customer_id         UUID NOT NULL REFERENCES customers.customers(id),
  note                TEXT NOT NULL,
  created_by_staff_id UUID,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ── customers.client_tags ─────────────────────────────────────
CREATE TABLE customers.client_tags (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers.customers(id),
  tag         TEXT NOT NULL,
  UNIQUE(business_id, customer_id, tag)
);

-- ── customers.blocked_clients ─────────────────────────────────
CREATE TABLE customers.blocked_clients (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers.customers(id),
  reason      TEXT,
  blocked_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id, customer_id)
);

-- ── FK: notifications → appointments ──────────────────────────
ALTER TABLE vendors.notifications
  ADD CONSTRAINT fk_notification_appointment
  FOREIGN KEY (appointment_id) REFERENCES customers.appointments(id) ON DELETE SET NULL;

-- ── Indexes ───────────────────────────────────────────────────
CREATE INDEX idx_businesses_slug     ON vendors.businesses(profile_slug) WHERE is_active = TRUE;
CREATE INDEX idx_businesses_stripe   ON vendors.businesses(stripe_customer_id);
CREATE INDEX idx_businesses_sms      ON vendors.businesses(sms_enabled) WHERE sms_enabled = TRUE;
CREATE INDEX idx_slots_business      ON vendors.time_slots(business_id, slot_datetime);
CREATE INDEX idx_slots_staff         ON vendors.time_slots(staff_id);
CREATE INDEX idx_slots_available     ON vendors.time_slots(business_id, slot_datetime) WHERE is_booked = FALSE AND is_blocked = FALSE;
CREATE INDEX idx_staff_business      ON vendors.staff(business_id) WHERE is_active = TRUE;
CREATE INDEX idx_services_business   ON vendors.services(business_id) WHERE is_active = TRUE;
CREATE INDEX idx_appointments_biz    ON customers.appointments(business_id);
CREATE INDEX idx_appointments_status ON customers.appointments(status);
CREATE INDEX idx_appointments_remind ON customers.appointments(status, reminder_sent) WHERE status = 'accepted' AND reminder_sent = FALSE;
CREATE INDEX idx_notifications_biz   ON vendors.notifications(business_id, is_read);
CREATE INDEX idx_reviews_business    ON customers.reviews(business_id);
CREATE INDEX idx_push_tokens_biz     ON vendors.push_tokens(business_id);

-- ── updated_at trigger ────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_businesses_updated_at   BEFORE UPDATE ON vendors.businesses   FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_subscriptions_updated_at BEFORE UPDATE ON vendors.subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_appointments_updated_at  BEFORE UPDATE ON customers.appointments FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── Auto-update avg_rating ────────────────────────────────────
CREATE OR REPLACE FUNCTION refresh_business_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE vendors.businesses
  SET avg_rating    = (SELECT ROUND(AVG(rating)::NUMERIC,1) FROM customers.reviews WHERE business_id = NEW.business_id),
      total_reviews = (SELECT COUNT(*) FROM customers.reviews WHERE business_id = NEW.business_id)
  WHERE id = NEW.business_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_refresh_rating
  AFTER INSERT OR UPDATE ON customers.reviews
  FOR EACH ROW EXECUTE FUNCTION refresh_business_rating();

-- ── RLS ───────────────────────────────────────────────────────
ALTER TABLE vendors.businesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages own business" ON vendors.businesses FOR ALL USING (auth.uid() = owner_id);

ALTER TABLE vendors.time_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages own slots"    ON vendors.time_slots FOR ALL USING (business_id IN (SELECT id FROM vendors.businesses WHERE owner_id = auth.uid()));
CREATE POLICY "Public reads available slots" ON vendors.time_slots FOR SELECT USING (is_booked = FALSE AND is_blocked = FALSE);

ALTER TABLE vendors.staff ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages staff"   ON vendors.staff FOR ALL USING (business_id IN (SELECT id FROM vendors.businesses WHERE owner_id = auth.uid()));
CREATE POLICY "Public reads staff"    ON vendors.staff FOR SELECT USING (is_active = TRUE);

ALTER TABLE vendors.services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages services" ON vendors.services FOR ALL USING (business_id IN (SELECT id FROM vendors.businesses WHERE owner_id = auth.uid()));
CREATE POLICY "Public reads services"  ON vendors.services FOR SELECT USING (is_active = TRUE);

ALTER TABLE vendors.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages subscription" ON vendors.subscriptions FOR ALL USING (business_id IN (SELECT id FROM vendors.businesses WHERE owner_id = auth.uid()));

ALTER TABLE vendors.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads notifications" ON vendors.notifications FOR ALL USING (business_id IN (SELECT id FROM vendors.businesses WHERE owner_id = auth.uid()));

ALTER TABLE customers.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.reviews      ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads reviews" ON customers.reviews FOR SELECT USING (TRUE);
