-- ============================================
-- MIGRATION 010: Add Multi-Tenancy Support
-- CRITICAL: Add operator_id to all core tables
-- ============================================
-- This migration implements tenant isolation by adding
-- operator_id foreign key to all core tables

BEGIN;

-- ============================================
-- STEP 1: Add operator_id to routes table
-- ============================================
DO $$
BEGIN
  -- Add column if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='routes' AND column_name='operator_id') THEN
    ALTER TABLE routes ADD COLUMN operator_id INTEGER;

    -- Set default value for existing rows (assign to first operator)
    UPDATE routes SET operator_id = (SELECT id FROM operators ORDER BY id LIMIT 1) WHERE operator_id IS NULL;

    -- Make it NOT NULL and add FK constraint
    ALTER TABLE routes ALTER COLUMN operator_id SET NOT NULL;
    ALTER TABLE routes ADD CONSTRAINT fk_routes_operator
      FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE;

    RAISE NOTICE '✅ Added operator_id to routes table';
  ELSE
    RAISE NOTICE 'ℹ️  operator_id already exists in routes table';
  END IF;
END $$;

-- ============================================
-- STEP 2: Add operator_id to trips table
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='trips' AND column_name='operator_id') THEN
    ALTER TABLE trips ADD COLUMN operator_id INTEGER;

    -- Set default value from route's operator_id
    UPDATE trips t
    SET operator_id = r.operator_id
    FROM routes r
    WHERE t.route_id = r.id AND t.operator_id IS NULL;

    -- Make it NOT NULL and add FK constraint
    ALTER TABLE trips ALTER COLUMN operator_id SET NOT NULL;
    ALTER TABLE trips ADD CONSTRAINT fk_trips_operator
      FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE;

    RAISE NOTICE '✅ Added operator_id to trips table';
  ELSE
    RAISE NOTICE 'ℹ️  operator_id already exists in trips table';
  END IF;
END $$;

-- ============================================
-- STEP 3: Add operator_id to seats table
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='seats' AND column_name='operator_id') THEN
    ALTER TABLE seats ADD COLUMN operator_id INTEGER;

    -- Set default value from trip's operator_id
    UPDATE seats s
    SET operator_id = t.operator_id
    FROM trips t
    WHERE s.trip_id = t.id AND s.operator_id IS NULL;

    -- Make it NOT NULL and add FK constraint
    ALTER TABLE seats ALTER COLUMN operator_id SET NOT NULL;
    ALTER TABLE seats ADD CONSTRAINT fk_seats_operator
      FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE;

    RAISE NOTICE '✅ Added operator_id to seats table';
  ELSE
    RAISE NOTICE 'ℹ️  operator_id already exists in seats table';
  END IF;
END $$;

-- ============================================
-- STEP 4: Add operator_id to bookings table
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='bookings' AND column_name='operator_id') THEN
    ALTER TABLE bookings ADD COLUMN operator_id INTEGER;

    -- Set default value from trip's operator_id
    UPDATE bookings b
    SET operator_id = t.operator_id
    FROM trips t
    WHERE b.trip_id = t.id AND b.operator_id IS NULL;

    -- Make it NOT NULL and add FK constraint
    ALTER TABLE bookings ALTER COLUMN operator_id SET NOT NULL;
    ALTER TABLE bookings ADD CONSTRAINT fk_bookings_operator
      FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE;

    RAISE NOTICE '✅ Added operator_id to bookings table';
  ELSE
    RAISE NOTICE 'ℹ️  operator_id already exists in bookings table';
  END IF;
END $$;

-- ============================================
-- STEP 5: Add operator_id to payments table
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='operator_id') THEN
    ALTER TABLE payments ADD COLUMN operator_id INTEGER;

    -- Set default value from booking's operator_id
    UPDATE payments p
    SET operator_id = b.operator_id
    FROM bookings b
    WHERE p.booking_reference = b.booking_reference AND p.operator_id IS NULL;

    -- Make it NOT NULL and add FK constraint
    ALTER TABLE payments ALTER COLUMN operator_id SET NOT NULL;
    ALTER TABLE payments ADD CONSTRAINT fk_payments_operator
      FOREIGN KEY (operator_id) REFERENCES operators(id) ON DELETE CASCADE;

    RAISE NOTICE '✅ Added operator_id to payments table';
  ELSE
    RAISE NOTICE 'ℹ️  operator_id already exists in payments table';
  END IF;
END $$;

-- ============================================
-- STEP 6: Update users table with operator relationship
-- ============================================
DO $$
BEGIN
  -- Add operator_id to users (for operator admins/staff)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='users' AND column_name='operator_id') THEN
    ALTER TABLE users ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE SET NULL;
    RAISE NOTICE '✅ Added operator_id to users table';
  ELSE
    RAISE NOTICE 'ℹ️  operator_id already exists in users table';
  END IF;

  -- Add FK constraint from operators.created_by to users (only if created_by column exists)
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='operators' AND column_name='created_by')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'fk_operators_created_by')
  THEN
    ALTER TABLE operators ADD CONSTRAINT fk_operators_created_by
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
    RAISE NOTICE '✅ Added created_by FK to operators table';
  ELSE
    RAISE NOTICE 'ℹ️  Skipped created_by FK (column does not exist or constraint already exists)';
  END IF;
END $$;

-- ============================================
-- STEP 7: Create Composite Indexes for Performance
-- ============================================

-- Routes: operator-specific queries
DROP INDEX IF EXISTS idx_routes_operator_id;
DROP INDEX IF EXISTS idx_routes_operator_active;
DROP INDEX IF EXISTS idx_routes_operator_origin_dest;
CREATE INDEX idx_routes_operator_active ON routes(operator_id, is_active);
CREATE INDEX idx_routes_operator_origin_dest ON routes(operator_id, origin, destination);

-- Trips: operator-specific searches
DROP INDEX IF EXISTS idx_trips_route_id;
DROP INDEX IF EXISTS idx_trips_operator_route;
DROP INDEX IF EXISTS idx_trips_operator_status;
CREATE INDEX idx_trips_operator_route ON trips(operator_id, route_id, departure_time);
CREATE INDEX idx_trips_operator_status ON trips(operator_id, status, departure_time);

-- Seats: operator-specific availability
DROP INDEX IF EXISTS idx_seats_available;
DROP INDEX IF EXISTS idx_seats_operator_trip_available;
CREATE INDEX idx_seats_operator_trip_available ON seats(operator_id, trip_id, is_available) WHERE is_available = true;

-- Bookings: operator-specific reporting
DROP INDEX IF EXISTS idx_bookings_trip_id;
DROP INDEX IF EXISTS idx_bookings_operator_status;
DROP INDEX IF EXISTS idx_bookings_operator_trip;
CREATE INDEX idx_bookings_operator_status ON bookings(operator_id, booking_status, created_at DESC);
CREATE INDEX idx_bookings_operator_trip ON bookings(operator_id, trip_id);

-- Payments: operator-specific financial reporting
DROP INDEX IF EXISTS idx_payments_operator_status;
CREATE INDEX idx_payments_operator_status ON payments(operator_id, status, created_at DESC);

-- ============================================
-- STEP 8: Add Data Validation Constraints
-- ============================================

-- Ensure route belongs to same operator as trip
CREATE OR REPLACE FUNCTION check_trip_route_operator()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM routes
    WHERE id = NEW.route_id AND operator_id = NEW.operator_id
  ) THEN
    RAISE EXCEPTION 'Route does not belong to operator %', NEW.operator_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_check_trip_route_operator ON trips;
CREATE TRIGGER trigger_check_trip_route_operator
  BEFORE INSERT OR UPDATE ON trips
  FOR EACH ROW
  EXECUTE FUNCTION check_trip_route_operator();

-- ============================================
-- STEP 9: Create Tenant Isolation View
-- ============================================

-- View to easily query operator statistics
CREATE OR REPLACE VIEW operator_statistics AS
SELECT
  o.id as operator_id,
  o.company_name,
  o.subdomain,
  o.subscription_plan,
  o.subscription_status,
  COUNT(DISTINCT r.id) as total_routes,
  COUNT(DISTINCT t.id) as total_trips,
  COUNT(DISTINCT CASE WHEN t.departure_time >= CURRENT_DATE THEN t.id END) as upcoming_trips,
  COUNT(DISTINCT b.id) as total_bookings,
  COALESCE(SUM(CASE WHEN b.booking_status = 'confirmed' THEN b.total_price ELSE 0 END), 0) as total_revenue,
  COUNT(DISTINCT u.id) FILTER (WHERE u.role_type::text = 'agent') as total_agents,
  o.is_active,
  o.created_at,
  o.updated_at
FROM operators o
LEFT JOIN routes r ON o.id = r.operator_id
LEFT JOIN trips t ON r.id = t.route_id
LEFT JOIN bookings b ON t.id = b.trip_id
LEFT JOIN users u ON o.id = u.operator_id AND u.is_active = true
WHERE o.deleted_at IS NULL
GROUP BY o.id, o.company_name, o.subdomain, o.subscription_plan, o.subscription_status, o.is_active, o.created_at, o.updated_at;

COMMENT ON VIEW operator_statistics IS 'Aggregated statistics for each operator';

-- ============================================
-- STEP 10: Update agent_commissions table
-- ============================================
DO $$
BEGIN
  -- Update agent_commissions.operator_id constraint if table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'agent_commissions') THEN
    -- Add NOT NULL constraint if operator_id exists but is nullable
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name='agent_commissions' AND column_name='operator_id' AND is_nullable='YES'
    ) THEN
      -- Set operator_id from bookings for existing records
      UPDATE agent_commissions ac
      SET operator_id = b.operator_id
      FROM bookings b
      WHERE ac.booking_id = b.id AND ac.operator_id IS NULL;

      -- Make it NOT NULL
      ALTER TABLE agent_commissions ALTER COLUMN operator_id SET NOT NULL;
      RAISE NOTICE '✅ Updated agent_commissions.operator_id to NOT NULL';
    END IF;
  END IF;
END $$;

-- ============================================
-- VERIFICATION & SUMMARY
-- ============================================
DO $$
DECLARE
  total_operators INTEGER;
  total_routes INTEGER;
  total_trips INTEGER;
  total_bookings INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_operators FROM operators WHERE deleted_at IS NULL;
  SELECT COUNT(*) INTO total_routes FROM routes;
  SELECT COUNT(*) INTO total_trips FROM trips;
  SELECT COUNT(*) INTO total_bookings FROM bookings;

  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Multi-Tenancy Migration Completed!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '📊 Database Statistics:';
  RAISE NOTICE '   - Operators: %', total_operators;
  RAISE NOTICE '   - Routes: %', total_routes;
  RAISE NOTICE '   - Trips: %', total_trips;
  RAISE NOTICE '   - Bookings: %', total_bookings;
  RAISE NOTICE '';
  RAISE NOTICE '🔑 Changes Applied:';
  RAISE NOTICE '   ✓ Added operator_id to routes table';
  RAISE NOTICE '   ✓ Added operator_id to trips table';
  RAISE NOTICE '   ✓ Added operator_id to seats table';
  RAISE NOTICE '   ✓ Added operator_id to bookings table';
  RAISE NOTICE '   ✓ Added operator_id to payments table';
  RAISE NOTICE '   ✓ Created composite indexes for performance';
  RAISE NOTICE '   ✓ Added data validation constraints';
  RAISE NOTICE '   ✓ Created operator statistics view';
  RAISE NOTICE '';
  RAISE NOTICE '⚠️  IMPORTANT: Update your application code to:';
  RAISE NOTICE '   1. Include operator_id in all INSERT queries';
  RAISE NOTICE '   2. Filter all SELECT queries by operator_id';
  RAISE NOTICE '   3. Set operator context from subdomain/auth';
  RAISE NOTICE '========================================';
END $$;

COMMIT;
