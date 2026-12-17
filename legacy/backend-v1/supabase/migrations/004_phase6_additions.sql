-- ============================================================
-- APPOINTLY — Migration 004: Phase 6 Additions
-- reminder_sent column already included in 001. Safety check only.
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'customers'
      AND table_name   = 'appointments'
      AND column_name  = 'reminder_sent'
  ) THEN
    ALTER TABLE customers.appointments ADD COLUMN reminder_sent BOOLEAN DEFAULT FALSE;
    CREATE INDEX idx_appt_reminder ON customers.appointments(status, reminder_sent)
      WHERE status = 'accepted' AND reminder_sent = FALSE;
  END IF;
END $$;
