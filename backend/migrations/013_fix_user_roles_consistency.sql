-- ============================================
-- MIGRATION 013 v3: Fix User Type/Role Inconsistency
-- PRIORITY: CRITICAL - Consolidates user authentication
-- FIXED: Works with existing schema (agent data in users table)
-- ============================================

BEGIN;

-- ============================================
-- STEP 1: Analyze Current State
-- ============================================
DO $$
DECLARE
  has_user_type BOOLEAN;
  has_role BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'user_type'
  ) INTO has_user_type;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'role'
  ) INTO has_role;

  RAISE NOTICE '📊 Current State:';
  RAISE NOTICE '   - users.user_type exists: %', has_user_type;
  RAISE NOTICE '   - users.role exists: %', has_role;
END $$;

-- ============================================
-- STEP 2: Create Unified Role Enum Type
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role_type') THEN
    CREATE TYPE user_role_type AS ENUM (
      'super_admin',      -- Platform administrator (Pothik team)
      'operator_admin',   -- Bus company owner/admin
      'operator_staff',   -- Bus company staff
      'agent',           -- Booking agent
      'passenger'        -- End customer (future use)
    );
    RAISE NOTICE '✅ Created user_role_type enum';
  ELSE
    RAISE NOTICE 'ℹ️  user_role_type enum already exists';
  END IF;
END $$;

-- ============================================
-- STEP 3: Add new role_type column
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'role_type'
  ) THEN
    ALTER TABLE users ADD COLUMN role_type user_role_type;
    RAISE NOTICE '✅ Added role_type column';
  END IF;
END $$;

-- ============================================
-- STEP 4: Migrate existing data
-- ============================================
DO $$
DECLARE
  migrated_count INTEGER := 0;
BEGIN
  -- Migrate from user_type if it exists
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'user_type'
  ) THEN
    UPDATE users
    SET role_type = CASE
      WHEN user_type = 'super_admin' THEN 'super_admin'::user_role_type
      WHEN user_type = 'admin' THEN 'operator_admin'::user_role_type
      WHEN user_type = 'operator_admin' THEN 'operator_admin'::user_role_type
      WHEN user_type = 'staff' THEN 'operator_staff'::user_role_type
      WHEN user_type = 'operator_staff' THEN 'operator_staff'::user_role_type
      WHEN user_type = 'agent' THEN 'agent'::user_role_type
      WHEN user_type = 'passenger' THEN 'passenger'::user_role_type
      ELSE 'passenger'::user_role_type
    END
    WHERE role_type IS NULL;

    GET DIAGNOSTICS migrated_count = ROW_COUNT;
    RAISE NOTICE '✅ Migrated % users from user_type', migrated_count;
  END IF;

  -- Migrate from role if it exists
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'role'
  ) THEN
    UPDATE users
    SET role_type = CASE
      WHEN role = 'super_admin' THEN 'super_admin'::user_role_type
      WHEN role = 'admin' THEN 'operator_admin'::user_role_type
      WHEN role = 'operator_admin' THEN 'operator_admin'::user_role_type
      WHEN role = 'staff' THEN 'operator_staff'::user_role_type
      WHEN role = 'operator_staff' THEN 'operator_staff'::user_role_type
      WHEN role = 'agent' THEN 'agent'::user_role_type
      WHEN role = 'passenger' THEN 'passenger'::user_role_type
      ELSE 'passenger'::user_role_type
    END
    WHERE role_type IS NULL;

    GET DIAGNOSTICS migrated_count = ROW_COUNT;
    RAISE NOTICE '✅ Migrated % users from role', migrated_count;
  END IF;

  -- Set default for any remaining NULL values
  UPDATE users
  SET role_type = 'passenger'::user_role_type
  WHERE role_type IS NULL;

  GET DIAGNOSTICS migrated_count = ROW_COUNT;
  IF migrated_count > 0 THEN
    RAISE NOTICE '✅ Set default role_type for % users', migrated_count;
  END IF;
END $$;

-- ============================================
-- STEP 5: Make role_type NOT NULL
-- ============================================
DO $$
BEGIN
  ALTER TABLE users ALTER COLUMN role_type SET NOT NULL;
  RAISE NOTICE '✅ Set role_type to NOT NULL';
END $$;

-- ============================================
-- STEP 6: Drop dependent objects before dropping columns
-- ============================================
DO $$
BEGIN
  -- Drop agent_balances view (depends on user_type)
  DROP VIEW IF EXISTS agent_balances CASCADE;
  RAISE NOTICE '✅ Dropped agent_balances view (will recreate with role_type)';

  -- Drop calculate_agent_commission function (depends on user_type)
  DROP FUNCTION IF EXISTS calculate_agent_commission(INTEGER, INTEGER, NUMERIC) CASCADE;
  RAISE NOTICE '✅ Dropped calculate_agent_commission function (will recreate with role_type)';
END $$;

-- ============================================
-- STEP 7: Drop old columns
-- ============================================
DO $$
BEGIN
  -- Drop user_type column if it exists
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'user_type'
  ) THEN
    ALTER TABLE users DROP COLUMN user_type CASCADE;
    RAISE NOTICE '✅ Dropped user_type column';
  END IF;

  -- Drop role column if it exists
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'role'
  ) THEN
    ALTER TABLE users DROP COLUMN role CASCADE;
    RAISE NOTICE '✅ Dropped role column';
  END IF;
END $$;

-- ============================================
-- STEP 8: Recreate calculate_agent_commission function with role_type
-- Updated to work with agent data stored in users table
-- ============================================
CREATE OR REPLACE FUNCTION calculate_agent_commission(
    p_booking_id INTEGER,
    p_agent_id INTEGER,
    p_booking_amount NUMERIC
)
RETURNS VOID AS $$
DECLARE
    v_commission_rate DECIMAL(5,2);
    v_commission_amount DECIMAL(10,2);
    v_operator_id INTEGER;
    v_booking_reference VARCHAR(20);
BEGIN
    -- Get agent's commission rate from users table (updated to use role_type)
    SELECT commission_rate INTO v_commission_rate
    FROM users
    WHERE id = p_agent_id AND role_type = 'agent' AND agent_status = 'active';

    IF v_commission_rate IS NULL THEN
        RAISE EXCEPTION 'Agent not found or inactive';
    END IF;

    -- Calculate commission amount
    v_commission_amount := ROUND((p_booking_amount * v_commission_rate / 100)::NUMERIC, 2);

    -- Get operator_id and booking_reference from booking
    SELECT operator_id, booking_reference INTO v_operator_id, v_booking_reference
    FROM bookings
    WHERE id = p_booking_id;

    -- Insert commission record
    INSERT INTO agent_commissions (
        agent_id,
        operator_id,
        booking_reference,
        booking_id,
        commission_amount,
        commission_rate,
        booking_amount,
        status
    ) VALUES (
        p_agent_id,
        v_operator_id,
        v_booking_reference,
        p_booking_id,
        v_commission_amount,
        v_commission_rate,
        p_booking_amount,
        'pending'
    );

    -- Update booking with commission info
    UPDATE bookings
    SET agent_id = p_agent_id,
        agent_commission_amount = v_commission_amount
    WHERE id = p_booking_id;

END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION calculate_agent_commission IS 'Calculate and record agent commission for a booking (updated for role_type)';

-- ============================================
-- STEP 9: Recreate agent_balances view with role_type
-- Updated to work with agent data stored in users table
-- ============================================
CREATE OR REPLACE VIEW agent_balances AS
SELECT
    u.id as agent_id,
    u.full_name as agent_name,
    u.email as agent_email,
    u.agent_code,
    u.agent_status,
    u.commission_rate,
    COALESCE(SUM(CASE WHEN ac.status = 'pending' THEN ac.commission_amount ELSE 0 END), 0) as pending_commission,
    COALESCE(SUM(CASE WHEN ac.status = 'approved' THEN ac.commission_amount ELSE 0 END), 0) as approved_commission,
    COALESCE(SUM(CASE WHEN ac.status = 'paid' THEN ac.commission_amount ELSE 0 END), 0) as total_paid,
    COALESCE(SUM(CASE WHEN ac.status IN ('pending', 'approved') THEN ac.commission_amount ELSE 0 END), 0) as current_balance,
    COUNT(CASE WHEN ac.status = 'pending' THEN 1 END) as pending_bookings,
    COUNT(CASE WHEN ac.status IN ('approved', 'paid') THEN 1 END) as total_bookings
FROM users u
LEFT JOIN agent_commissions ac ON u.id = ac.agent_id
WHERE u.role_type = 'agent'  -- Updated to use role_type instead of user_type
GROUP BY u.id, u.full_name, u.email, u.agent_code, u.agent_status, u.commission_rate;

COMMENT ON VIEW agent_balances IS 'Real-time view of agent commission balances (updated for role_type)';

-- ============================================
-- STEP 10: Add role-based constraints
-- ============================================
DO $$
BEGIN
  -- Super admins should not have operator_id
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_name = 'check_super_admin_no_operator'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT check_super_admin_no_operator
      CHECK (role_type != 'super_admin' OR operator_id IS NULL);
    RAISE NOTICE '✅ Added super_admin constraint';
  END IF;

  -- Operator admins/staff must have operator_id
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.check_constraints
    WHERE constraint_name = 'check_operator_roles_have_operator'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT check_operator_roles_have_operator
      CHECK (
        role_type NOT IN ('operator_admin', 'operator_staff')
        OR operator_id IS NOT NULL
      );
    RAISE NOTICE '✅ Added operator roles constraint';
  END IF;
END $$;

-- ============================================
-- STEP 11: Create Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_users_role_type ON users(role_type) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_users_operator_role ON users(operator_id, role_type) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role_type, is_active);

-- ============================================
-- STEP 12: Create Role Permission View
-- ============================================
CREATE OR REPLACE VIEW user_permissions AS
SELECT
  u.id as user_id,
  u.email,
  u.full_name,
  u.role_type,
  u.operator_id,
  o.company_name,
  o.subdomain,
  -- Permission flags based on role
  CASE u.role_type
    WHEN 'super_admin' THEN jsonb_build_object(
      'manage_operators', true,
      'view_all_data', true,
      'manage_billing', true,
      'manage_users', true,
      'manage_routes', true,
      'manage_trips', true,
      'manage_bookings', true,
      'view_reports', true,
      'manage_agents', true,
      'manage_settings', true
    )
    WHEN 'operator_admin' THEN jsonb_build_object(
      'manage_operators', false,
      'view_all_data', false,
      'manage_billing', true,
      'manage_users', true,
      'manage_routes', true,
      'manage_trips', true,
      'manage_bookings', true,
      'view_reports', true,
      'manage_agents', true,
      'manage_settings', true
    )
    WHEN 'operator_staff' THEN jsonb_build_object(
      'manage_operators', false,
      'view_all_data', false,
      'manage_billing', false,
      'manage_users', false,
      'manage_routes', true,
      'manage_trips', true,
      'manage_bookings', true,
      'view_reports', false,
      'manage_agents', false,
      'manage_settings', false
    )
    WHEN 'agent' THEN jsonb_build_object(
      'manage_operators', false,
      'view_all_data', false,
      'manage_billing', false,
      'manage_users', false,
      'manage_routes', false,
      'manage_trips', false,
      'manage_bookings', true,
      'view_reports', false,
      'manage_agents', false,
      'manage_settings', false
    )
    ELSE jsonb_build_object(
      'manage_operators', false,
      'view_all_data', false,
      'manage_billing', false,
      'manage_users', false,
      'manage_routes', false,
      'manage_trips', false,
      'manage_bookings', false,
      'view_reports', false,
      'manage_agents', false,
      'manage_settings', false
    )
  END as permissions,
  u.is_active,
  u.created_at
FROM users u
LEFT JOIN operators o ON u.operator_id = o.id
WHERE u.is_active = true;

COMMENT ON VIEW user_permissions IS 'User permissions matrix based on role type';

-- ============================================
-- STEP 13: Create Helper Functions
-- ============================================

-- Function to check if user has permission
CREATE OR REPLACE FUNCTION user_has_permission(
  p_user_id INTEGER,
  p_permission VARCHAR(50)
)
RETURNS BOOLEAN AS $$
DECLARE
  v_has_permission BOOLEAN;
BEGIN
  SELECT (permissions ->> p_permission)::BOOLEAN
  INTO v_has_permission
  FROM user_permissions
  WHERE user_id = p_user_id AND is_active = true;

  RETURN COALESCE(v_has_permission, false);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION user_has_permission IS 'Check if user has specific permission based on role';

-- Function to get user role info
CREATE OR REPLACE FUNCTION get_user_role_info(p_user_id INTEGER)
RETURNS TABLE (
  role_type user_role_type,
  operator_id INTEGER,
  company_name VARCHAR(255),
  permissions JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    up.role_type,
    up.operator_id,
    up.company_name,
    up.permissions
  FROM user_permissions up
  WHERE up.user_id = p_user_id;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_user_role_info IS 'Get complete role information for a user';

-- ============================================
-- STEP 14: Add Comments
-- ============================================
COMMENT ON COLUMN users.role_type IS 'Unified role type: super_admin, operator_admin, operator_staff, agent, passenger';
COMMENT ON TYPE user_role_type IS 'Enum defining all possible user roles in the system';

-- ============================================
-- VERIFICATION & SUMMARY
-- ============================================
DO $$
DECLARE
  total_users INTEGER;
  super_admins INTEGER;
  operator_admins INTEGER;
  operator_staff INTEGER;
  agents INTEGER;
  passengers INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_users FROM users WHERE is_active = true;
  SELECT COUNT(*) INTO super_admins FROM users WHERE role_type = 'super_admin' AND is_active = true;
  SELECT COUNT(*) INTO operator_admins FROM users WHERE role_type = 'operator_admin' AND is_active = true;
  SELECT COUNT(*) INTO operator_staff FROM users WHERE role_type = 'operator_staff' AND is_active = true;
  SELECT COUNT(*) INTO agents FROM users WHERE role_type = 'agent' AND is_active = true;
  SELECT COUNT(*) INTO passengers FROM users WHERE role_type = 'passenger' AND is_active = true;

  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ User Roles Consolidated!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '📊 User Distribution:';
  RAISE NOTICE '   - Total Users: %', total_users;
  RAISE NOTICE '   - Super Admins: %', super_admins;
  RAISE NOTICE '   - Operator Admins: %', operator_admins;
  RAISE NOTICE '   - Operator Staff: %', operator_staff;
  RAISE NOTICE '   - Agents: %', agents;
  RAISE NOTICE '   - Passengers: %', passengers;
  RAISE NOTICE '';
  RAISE NOTICE '🔑 Changes Applied:';
  RAISE NOTICE '   ✓ Created user_role_type enum';
  RAISE NOTICE '   ✓ Added role_type column (NOT NULL)';
  RAISE NOTICE '   ✓ Migrated data from user_type/role';
  RAISE NOTICE '   ✓ Dropped old user_type and role columns';
  RAISE NOTICE '   ✓ Recreated agent_balances view with role_type';
  RAISE NOTICE '   ✓ Recreated calculate_agent_commission function';
  RAISE NOTICE '   ✓ Added role-based constraints';
  RAISE NOTICE '   ✓ Created user_permissions view';
  RAISE NOTICE '   ✓ Added permission helper functions';
  RAISE NOTICE '';
  RAISE NOTICE '✨ Available Roles:';
  RAISE NOTICE '   • super_admin - Platform administrator';
  RAISE NOTICE '   • operator_admin - Bus company owner';
  RAISE NOTICE '   • operator_staff - Bus company staff';
  RAISE NOTICE '   • agent - Booking agent';
  RAISE NOTICE '   • passenger - End customer';
  RAISE NOTICE '';
  RAISE NOTICE '💡 Usage:';
  RAISE NOTICE '   - user_has_permission(user_id, ''manage_routes'')';
  RAISE NOTICE '   - get_user_role_info(user_id)';
  RAISE NOTICE '   - SELECT * FROM user_permissions';
  RAISE NOTICE '   - SELECT * FROM agent_balances';
  RAISE NOTICE '========================================';
END $$;

COMMIT;
