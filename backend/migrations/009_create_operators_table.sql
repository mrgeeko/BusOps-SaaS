-- ============================================
-- MIGRATION 009: Create Operators Table
-- CRITICAL: Foundation for Multi-Tenancy
-- ============================================
-- This migration creates the operators (bus companies) table
-- which is the foundation for multi-tenant SaaS architecture

BEGIN;

-- ============================================
-- CREATE OPERATORS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS operators (
  -- Primary Key
  id SERIAL PRIMARY KEY,

  -- Company Information
  company_name VARCHAR(255) NOT NULL,
  company_logo_url TEXT,
  subdomain VARCHAR(100) UNIQUE NOT NULL,  -- e.g., greenline.pothik.com

  -- Contact Details
  contact_email VARCHAR(255) NOT NULL,
  contact_phone VARCHAR(20) NOT NULL,
  address TEXT,
  city VARCHAR(100),
  country VARCHAR(100) DEFAULT 'Bangladesh',

  -- Subscription & Billing
  subscription_plan VARCHAR(50) DEFAULT 'starter' CHECK (subscription_plan IN ('starter', 'professional', 'enterprise', 'custom')),
  subscription_status VARCHAR(20) DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'suspended', 'cancelled', 'expired')),
  trial_ends_at TIMESTAMP,
  subscription_started_at TIMESTAMP,
  subscription_ends_at TIMESTAMP,

  -- Plan Limits
  max_buses INTEGER DEFAULT 5,
  max_routes INTEGER DEFAULT 20,
  max_agents INTEGER DEFAULT 10,
  max_trips_per_month INTEGER DEFAULT 500,

  -- Branding & Customization
  primary_color VARCHAR(7) DEFAULT '#006A4E',
  secondary_color VARCHAR(7) DEFAULT '#DC143C',
  accent_color VARCHAR(7) DEFAULT '#F4A300',
  custom_domain VARCHAR(255),

  -- Settings
  timezone VARCHAR(50) DEFAULT 'Asia/Dhaka',
  currency VARCHAR(3) DEFAULT 'BDT' CHECK (currency IN ('BDT', 'USD', 'EUR')),
  language VARCHAR(10) DEFAULT 'en' CHECK (language IN ('en', 'bn')),
  settings JSONB DEFAULT '{}'::JSONB,  -- Custom operator settings

  -- Features enabled based on plan
  features JSONB DEFAULT '{
    "online_booking": true,
    "agent_network": false,
    "analytics": false,
    "api_access": false,
    "white_label": false,
    "priority_support": false
  }'::JSONB,

  -- Onboarding
  onboarding_completed BOOLEAN DEFAULT false,
  onboarding_step INTEGER DEFAULT 1,
  onboarding_data JSONB DEFAULT '{}'::JSONB,

  -- Status
  is_active BOOLEAN DEFAULT true,
  is_verified BOOLEAN DEFAULT false,
  verified_at TIMESTAMP,
  suspended_reason TEXT,

  -- Audit Trail
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,
  created_by INTEGER,  -- Will add FK after users table update

  -- Constraints
  CONSTRAINT check_subscription_dates CHECK (
    (trial_ends_at IS NULL OR trial_ends_at > created_at) AND
    (subscription_started_at IS NULL OR subscription_ends_at IS NULL OR subscription_ends_at > subscription_started_at)
  )
);

-- ============================================
-- INDEXES
-- ============================================
CREATE UNIQUE INDEX idx_operators_subdomain ON operators(subdomain) WHERE deleted_at IS NULL;
CREATE INDEX idx_operators_subscription ON operators(subscription_status, subscription_ends_at);
CREATE INDEX idx_operators_active ON operators(is_active, deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_operators_plan ON operators(subscription_plan);
CREATE INDEX idx_operators_created ON operators(created_at DESC);

-- ============================================
-- TRIGGERS
-- ============================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_operators_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_operators_timestamp
  BEFORE UPDATE ON operators
  FOR EACH ROW
  EXECUTE FUNCTION update_operators_updated_at();

-- ============================================
-- SEED DATA: Demo Operators
-- ============================================
INSERT INTO operators (
  company_name,
  subdomain,
  contact_email,
  contact_phone,
  subscription_plan,
  subscription_status,
  trial_ends_at,
  max_buses,
  max_routes,
  max_agents,
  is_verified,
  verified_at,
  onboarding_completed
) VALUES
  -- Green Line Paribahan (Professional Plan - Active)
  (
    'Green Line Paribahan',
    'greenline',
    'info@greenline.com.bd',
    '+8801712345001',
    'professional',
    'active',
    NULL,
    20,
    50,
    50,
    true,
    CURRENT_TIMESTAMP,
    true
  ),
  -- Shyamoli Paribahan (Enterprise Plan - Active)
  (
    'Shyamoli Paribahan',
    'shyamoli',
    'contact@shyamoli.com',
    '+8801812345002',
    'enterprise',
    'active',
    NULL,
    100,
    200,
    200,
    true,
    CURRENT_TIMESTAMP,
    true
  ),
  -- Hanif Enterprise (Professional Plan - Active)
  (
    'Hanif Enterprise',
    'hanif',
    'info@hanifenterprises.com',
    '+8801912345003',
    'professional',
    'active',
    NULL,
    20,
    50,
    50,
    true,
    CURRENT_TIMESTAMP,
    true
  ),
  -- Demo Operator (Trial)
  (
    'Demo Bus Company',
    'demo',
    'demo@pothik.com',
    '+8801612345004',
    'starter',
    'trial',
    CURRENT_TIMESTAMP + INTERVAL '14 days',
    5,
    20,
    10,
    false,
    NULL,
    false
  )
ON CONFLICT (subdomain) DO NOTHING;

-- ============================================
-- COMMENTS
-- ============================================
COMMENT ON TABLE operators IS 'Bus operator companies (tenants in multi-tenant SaaS architecture)';
COMMENT ON COLUMN operators.subdomain IS 'Unique subdomain for operator (e.g., greenline.pothik.com)';
COMMENT ON COLUMN operators.subscription_plan IS 'Current subscription tier: starter, professional, enterprise';
COMMENT ON COLUMN operators.subscription_status IS 'Status: trial, active, suspended, cancelled, expired';
COMMENT ON COLUMN operators.features IS 'JSON object defining which features are enabled for this operator';
COMMENT ON COLUMN operators.settings IS 'Custom operator settings and preferences';
COMMENT ON COLUMN operators.deleted_at IS 'Soft delete timestamp - NULL means active';

-- ============================================
-- VERIFICATION
-- ============================================
DO $$
DECLARE
  operator_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO operator_count FROM operators;
  RAISE NOTICE '✅ Operators table created successfully!';
  RAISE NOTICE '📊 Seeded % demo operators', operator_count;
  RAISE NOTICE '🔑 Unique subdomain index created';
  RAISE NOTICE '⏰ Auto-update trigger activated';
END $$;

COMMIT;
