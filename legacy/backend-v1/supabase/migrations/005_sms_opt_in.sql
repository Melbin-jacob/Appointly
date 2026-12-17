-- ============================================================
-- APPOINTLY — Migration 005: SMS Opt-in
-- sms_enabled columns already included in 001. Safety check only.
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'vendors'
      AND table_name   = 'businesses'
      AND column_name  = 'sms_enabled'
  ) THEN
    ALTER TABLE vendors.businesses
      ADD COLUMN sms_enabled    BOOLEAN DEFAULT FALSE,
      ADD COLUMN sms_enabled_at TIMESTAMPTZ,
      ADD COLUMN sms_enabled_by TEXT;
  END IF;
END $$;

-- sms_audit table
CREATE TABLE IF NOT EXISTS vendors.sms_audit (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  enabled     BOOLEAN NOT NULL,
  note        TEXT,
  changed_at  TIMESTAMPTZ DEFAULT NOW()
);
