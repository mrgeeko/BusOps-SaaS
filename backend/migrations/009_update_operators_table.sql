-- ============================================
-- MIGRATION 009B: Update Existing Operators Table
-- Add missing columns for migration 010+ compatibility
-- ============================================

BEGIN;

-- Add deleted_at column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'operators' AND column_name = 'deleted_at'
  ) THEN
    ALTER TABLE operators ADD COLUMN deleted_at TIMESTAMP;
    RAISE NOTICE '✅ Added deleted_at column';
  ELSE
    RAISE NOTICE '⏭️  deleted_at column already exists';
  END IF;
END $$;

-- Add company_logo_url if missing (used in migrations)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'operators' AND column_name = 'company_logo_url'
  ) THEN
    ALTER TABLE operators ADD COLUMN company_logo_url TEXT;
    RAISE NOTICE '✅ Added company_logo_url column';
  END IF;
END $$;

-- Add city if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'operators' AND column_name = 'city'
  ) THEN
    ALTER TABLE operators ADD COLUMN city VARCHAR(100);
    RAISE NOTICE '✅ Added city column';
  END IF;
END $$;

-- Add country if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'operators' AND column_name = 'country'
  ) THEN
    ALTER TABLE operators ADD COLUMN country VARCHAR(100) DEFAULT 'Bangladesh';
    RAISE NOTICE '✅ Added country column';
  END IF;
END $$;

-- Add trial_ends_at if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'operators' AND column_name = 'trial_ends_at'
  ) THEN
    ALTER TABLE operators ADD COLUMN trial_ends_at TIMESTAMP;
    RAISE NOTICE '✅ Added trial_ends_at column';
  END IF;
END $$;

-- Add max_buses, max_routes, max_agents if missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'max_buses') THEN
    ALTER TABLE operators ADD COLUMN max_buses INTEGER DEFAULT 5;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'max_routes') THEN
    ALTER TABLE operators ADD COLUMN max_routes INTEGER DEFAULT 20;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'max_agents') THEN
    ALTER TABLE operators ADD COLUMN max_agents INTEGER DEFAULT 10;
  END IF;
  RAISE NOTICE '✅ Added plan limit columns';
END $$;

-- Add timezone, currency, language if missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'timezone') THEN
    ALTER TABLE operators ADD COLUMN timezone VARCHAR(50) DEFAULT 'Asia/Dhaka';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'currency') THEN
    ALTER TABLE operators ADD COLUMN currency VARCHAR(3) DEFAULT 'BDT';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'language') THEN
    ALTER TABLE operators ADD COLUMN language VARCHAR(10) DEFAULT 'en';
  END IF;
  RAISE NOTICE '✅ Added localization columns';
END $$;

-- Add is_active if missing (alias for status)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'is_active') THEN
    ALTER TABLE operators ADD COLUMN is_active BOOLEAN DEFAULT true;
    -- Set is_active based on existing status column
    UPDATE operators SET is_active = (status = 'active');
    RAISE NOTICE '✅ Added is_active column';
  END IF;
END $$;

-- Create index on deleted_at if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_operators_subdomain_active'
  ) THEN
    CREATE UNIQUE INDEX idx_operators_subdomain_active ON operators(subdomain) WHERE deleted_at IS NULL;
    RAISE NOTICE '✅ Created subdomain index with deleted_at filter';
  END IF;
END $$;

-- Create other useful indexes if missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_operators_active_deleted') THEN
    CREATE INDEX idx_operators_active_deleted ON operators(is_active, deleted_at) WHERE deleted_at IS NULL;
    RAISE NOTICE '✅ Created active status index';
  END IF;
END $$;

-- Update updated_at trigger if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_update_operators_timestamp') THEN
    CREATE OR REPLACE FUNCTION update_operators_updated_at()
    RETURNS TRIGGER AS $func$
    BEGIN
      NEW.updated_at = CURRENT_TIMESTAMP;
      RETURN NEW;
    END;
    $func$ LANGUAGE plpgsql;

    CREATE TRIGGER trigger_update_operators_timestamp
      BEFORE UPDATE ON operators
      FOR EACH ROW
      EXECUTE FUNCTION update_operators_updated_at();

    RAISE NOTICE '✅ Created updated_at trigger';
  ELSE
    RAISE NOTICE '⏭️  updated_at trigger already exists';
  END IF;
END $$;

-- Seed additional operators if needed
INSERT INTO operators (
  company_name,
  subdomain,
  contact_name,
  contact_email,
  contact_phone,
  subscription_plan,
  subscription_status,
  is_active
) VALUES
  ('Shyamoli Paribahan', 'shyamoli', 'Shyamoli Admin', 'contact@shyamoli.com', '+8801812345002', 'enterprise', 'active', true),
  ('Hanif Enterprise', 'hanif', 'Hanif Admin', 'info@hanifenterprises.com', '+8801912345003', 'premium', 'active', true)
ON CONFLICT (subdomain) DO NOTHING;

-- Final verification
DO $$
DECLARE
  operator_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO operator_count FROM operators;
  RAISE NOTICE '✅ Migration 009B completed successfully!';
  RAISE NOTICE '📊 Operators table updated with missing columns';
  RAISE NOTICE '📈 Total operators: %', operator_count;
END $$;

COMMIT;
