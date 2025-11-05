-- ============================================
-- MIGRATION 015: Extend Fleet & Add Staff Management
-- Works with existing buses table
-- ============================================

BEGIN;

-- ============================================
-- EXTEND: BUSES TABLE
-- Add missing columns to existing buses table
-- ============================================

-- Add document tracking columns
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='buses' AND column_name='fitness_certificate') THEN
    ALTER TABLE buses ADD COLUMN fitness_certificate VARCHAR(100);
    ALTER TABLE buses ADD COLUMN fitness_expiry_date DATE;
    ALTER TABLE buses ADD COLUMN insurance_policy VARCHAR(100);
    ALTER TABLE buses ADD COLUMN insurance_expiry_date DATE;
    ALTER TABLE buses ADD COLUMN route_permit VARCHAR(100);
    ALTER TABLE buses ADD COLUMN route_permit_expiry DATE;
    RAISE NOTICE '✅ Added document columns to buses';
  END IF;
END $$;

-- Add maintenance tracking columns
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='buses' AND column_name='last_service_date') THEN
    ALTER TABLE buses ADD COLUMN last_service_date DATE;
    ALTER TABLE buses ADD COLUMN next_service_due_date DATE;
    ALTER TABLE buses ADD COLUMN current_odometer_km INTEGER DEFAULT 0;
    RAISE NOTICE '✅ Added maintenance columns to buses';
  END IF;
END $$;

-- Add assigned driver column (FK will be added after staff table is created)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='buses' AND column_name='assigned_driver_id') THEN
    ALTER TABLE buses ADD COLUMN assigned_driver_id INTEGER;
    RAISE NOTICE '✅ Added assigned_driver_id to buses';
  END IF;
END $$;

-- Create indexes for expiry dates
CREATE INDEX IF NOT EXISTS idx_buses_fitness_expiry ON buses(fitness_expiry_date) WHERE fitness_expiry_date IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_buses_insurance_expiry ON buses(insurance_expiry_date) WHERE insurance_expiry_date IS NOT NULL;

-- ============================================
-- TABLE: BUS_MAINTENANCE_LOGS
-- ============================================
CREATE TABLE IF NOT EXISTS bus_maintenance_logs (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  bus_id INTEGER NOT NULL REFERENCES buses(id) ON DELETE CASCADE,

  -- Maintenance Details
  maintenance_type VARCHAR(50) NOT NULL,
  description TEXT NOT NULL,
  cost DECIMAL(10,2) DEFAULT 0,

  -- Service Provider
  service_provider VARCHAR(100),
  mechanic_name VARCHAR(100),

  -- Tracking
  start_date TIMESTAMP NOT NULL,
  completion_date TIMESTAMP,
  status VARCHAR(20) DEFAULT 'scheduled',

  -- Odometer Reading
  odometer_reading_km INTEGER,

  -- Parts Replaced (JSON array)
  parts_replaced JSONB DEFAULT '[]',

  -- Notes
  notes TEXT,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_maintenance_bus ON bus_maintenance_logs(bus_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_maintenance_operator ON bus_maintenance_logs(operator_id, start_date DESC);

COMMENT ON TABLE bus_maintenance_logs IS 'Maintenance and repair history for buses';

-- ============================================
-- TABLE: STAFF (Drivers, Conductors, Counter)
-- ============================================
CREATE TABLE IF NOT EXISTS staff (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

  -- Personal Information
  full_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(100),
  address TEXT,
  date_of_birth DATE,

  -- Employment Details
  staff_type VARCHAR(20) NOT NULL,
  employee_id VARCHAR(50) UNIQUE NOT NULL,
  joining_date DATE NOT NULL,

  -- Current Status
  employment_status VARCHAR(20) DEFAULT 'active',
  availability_status VARCHAR(20) DEFAULT 'available',

  -- Salary & Payment
  salary_amount DECIMAL(10,2),
  salary_type VARCHAR(20) DEFAULT 'monthly',
  bank_account_number VARCHAR(50),

  -- Documents (for Drivers)
  driving_license_number VARCHAR(50),
  license_expiry_date DATE,
  nid_number VARCHAR(20),

  -- Performance Tracking
  total_trips_assigned INTEGER DEFAULT 0,
  total_trips_completed INTEGER DEFAULT 0,
  customer_rating DECIMAL(3,2) DEFAULT 5.0,

  -- Emergency Contact
  emergency_contact_name VARCHAR(100),
  emergency_contact_phone VARCHAR(20),

  -- Notes
  notes TEXT,

  -- Status flags
  is_active BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_rating CHECK (customer_rating >= 0 AND customer_rating <= 5)
);

CREATE INDEX IF NOT EXISTS idx_staff_operator ON staff(operator_id, staff_type, employment_status);
CREATE INDEX IF NOT EXISTS idx_staff_type ON staff(staff_type, availability_status);
CREATE INDEX IF NOT EXISTS idx_staff_employee_id ON staff(employee_id);

COMMENT ON TABLE staff IS 'All staff members: drivers, conductors, counter staff';

-- ============================================
-- TABLE: STAFF_ATTENDANCE
-- ============================================
CREATE TABLE IF NOT EXISTS staff_attendance (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,

  -- Attendance Details
  attendance_date DATE NOT NULL,
  check_in_time TIMESTAMP,
  check_out_time TIMESTAMP,

  -- Status
  status VARCHAR(20) NOT NULL DEFAULT 'present',
  leave_type VARCHAR(30),

  -- Work Hours
  total_hours_worked DECIMAL(5,2),

  -- Notes
  remarks TEXT,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Unique constraint
  CONSTRAINT unique_attendance_per_day UNIQUE(staff_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_staff ON staff_attendance(staff_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_operator ON staff_attendance(operator_id, attendance_date DESC);

COMMENT ON TABLE staff_attendance IS 'Daily attendance tracking for all staff';

-- ============================================
-- TABLE: DUTY_ROSTER
-- ============================================
CREATE TABLE IF NOT EXISTS duty_roster (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,

  -- Staff Assignments
  driver_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  conductor_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,

  -- Assignment Details
  assignment_status VARCHAR(20) DEFAULT 'assigned',

  -- Confirmation
  driver_confirmed BOOLEAN DEFAULT false,
  conductor_confirmed BOOLEAN DEFAULT false,

  -- Tracking
  actual_departure_time TIMESTAMP,
  actual_arrival_time TIMESTAMP,

  -- Performance
  on_time_departure BOOLEAN,
  passenger_count INTEGER,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT different_driver_conductor CHECK (driver_id != conductor_id OR driver_id IS NULL OR conductor_id IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_roster_trip ON duty_roster(trip_id);
CREATE INDEX IF NOT EXISTS idx_roster_driver ON duty_roster(driver_id);
CREATE INDEX IF NOT EXISTS idx_roster_conductor ON duty_roster(conductor_id);

COMMENT ON TABLE duty_roster IS 'Driver and conductor assignments for each trip';

-- ============================================
-- TABLE: STAFF_LEAVE_REQUESTS
-- ============================================
CREATE TABLE IF NOT EXISTS staff_leave_requests (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,

  -- Leave Details
  leave_type VARCHAR(30) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days INTEGER NOT NULL,

  -- Reason
  reason TEXT NOT NULL,

  -- Approval Status
  status VARCHAR(20) DEFAULT 'pending',
  approval_remarks TEXT,
  approved_at TIMESTAMP,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_leave_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_leave_staff ON staff_leave_requests(staff_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_leave_operator_status ON staff_leave_requests(operator_id, status, start_date);

COMMENT ON TABLE staff_leave_requests IS 'Staff leave applications and approvals';

-- ============================================
-- UPDATE: Add FK from buses to staff
-- ============================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fk_buses_assigned_driver'
  ) THEN
    ALTER TABLE buses
      ADD CONSTRAINT fk_buses_assigned_driver
      FOREIGN KEY (assigned_driver_id) REFERENCES staff(id) ON DELETE SET NULL;
    RAISE NOTICE '✅ Added FK from buses to staff';
  END IF;
END $$;

-- ============================================
-- TRIGGERS: Auto-update timestamps
-- ============================================
DROP TRIGGER IF EXISTS update_maintenance_updated_at ON bus_maintenance_logs;
CREATE TRIGGER update_maintenance_updated_at BEFORE UPDATE ON bus_maintenance_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_staff_updated_at ON staff;
CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_attendance_updated_at ON staff_attendance;
CREATE TRIGGER update_attendance_updated_at BEFORE UPDATE ON staff_attendance
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_roster_updated_at ON duty_roster;
CREATE TRIGGER update_roster_updated_at BEFORE UPDATE ON duty_roster
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_leave_updated_at ON staff_leave_requests;
CREATE TRIGGER update_leave_updated_at BEFORE UPDATE ON staff_leave_requests
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- VIEWS: Staff Dashboard Summary
-- ============================================
CREATE OR REPLACE VIEW staff_availability_summary AS
SELECT
  s.operator_id,
  s.staff_type,
  COUNT(*) FILTER (WHERE s.employment_status = 'active' AND s.availability_status = 'available') as available_count,
  COUNT(*) FILTER (WHERE s.employment_status = 'active' AND s.availability_status = 'on_duty') as on_duty_count,
  COUNT(*) FILTER (WHERE s.employment_status = 'active' AND s.availability_status = 'on_leave') as on_leave_count,
  COUNT(*) FILTER (WHERE s.employment_status = 'active') as total_active
FROM staff s
WHERE s.is_active = true
GROUP BY s.operator_id, s.staff_type;

COMMENT ON VIEW staff_availability_summary IS 'Real-time staff availability by type';

-- ============================================
-- VIEWS: Fleet Status Summary
-- ============================================
CREATE OR REPLACE VIEW fleet_status_summary AS
SELECT
  b.operator_id,
  COUNT(*) FILTER (WHERE b.status = 'active') as active_buses,
  COUNT(*) FILTER (WHERE b.status = 'maintenance') as in_maintenance,
  COUNT(*) FILTER (WHERE b.status = 'inactive') as inactive,
  COUNT(*) as total_buses,
  COUNT(*) FILTER (WHERE b.fitness_expiry_date < CURRENT_DATE + INTERVAL '30 days' AND b.fitness_expiry_date IS NOT NULL) as expiring_fitness_soon,
  COUNT(*) FILTER (WHERE b.insurance_expiry_date < CURRENT_DATE + INTERVAL '30 days' AND b.insurance_expiry_date IS NOT NULL) as expiring_insurance_soon
FROM buses b
GROUP BY b.operator_id;

COMMENT ON VIEW fleet_status_summary IS 'Fleet operational status and document expiry alerts';

-- ============================================
-- VERIFICATION & SUMMARY
-- ============================================
DO $$
DECLARE
  staff_count INTEGER;
  buses_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO staff_count FROM staff;
  SELECT COUNT(*) INTO buses_count FROM buses;

  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Fleet & Staff Management Extended!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '🚌 Fleet Management:';
  RAISE NOTICE '   ✓ Extended buses table with documents';
  RAISE NOTICE '   ✓ Added bus_maintenance_logs table';
  RAISE NOTICE '   - Total buses: %', buses_count;
  RAISE NOTICE '';
  RAISE NOTICE '👥 Staff Management:';
  RAISE NOTICE '   ✓ Created staff table';
  RAISE NOTICE '   ✓ Created staff_attendance table';
  RAISE NOTICE '   ✓ Created duty_roster table';
  RAISE NOTICE '   ✓ Created staff_leave_requests table';
  RAISE NOTICE '   - Total staff: %', staff_count;
  RAISE NOTICE '';
  RAISE NOTICE '📊 Summary Views Created:';
  RAISE NOTICE '   ✓ staff_availability_summary';
  RAISE NOTICE '   ✓ fleet_status_summary';
  RAISE NOTICE '========================================';
END $$;

COMMIT;
