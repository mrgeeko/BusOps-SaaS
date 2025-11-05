-- ============================================
-- MIGRATION 014: Fleet & Staff Management
-- Adds comprehensive bus inventory and staff tracking
-- ============================================

BEGIN;

-- ============================================
-- TABLE: BUSES (Fleet Inventory)
-- ============================================
CREATE TABLE IF NOT EXISTS buses (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

  -- Registration & Identification
  registration_number VARCHAR(50) UNIQUE NOT NULL,
  bus_name VARCHAR(100),                        -- Optional: Bus nick name (e.g., "Sonar Bangla")
  bus_type VARCHAR(50) DEFAULT 'Standard',      -- 'AC', 'Non-AC', 'Sleeper', 'Double-Decker'

  -- Capacity
  total_seats INTEGER NOT NULL DEFAULT 40,
  seat_configuration VARCHAR(20) DEFAULT '2-2', -- '2-2', '2-3', '1-2' layout

  -- Current Status
  operational_status VARCHAR(20) DEFAULT 'active', -- 'active', 'maintenance', 'retired', 'breakdown'
  current_location VARCHAR(100),                   -- Last known location
  gps_enabled BOOLEAN DEFAULT false,

  -- Documents (with expiry tracking)
  fitness_certificate_number VARCHAR(100),
  fitness_expiry_date DATE,
  insurance_policy_number VARCHAR(100),
  insurance_provider VARCHAR(100),
  insurance_expiry_date DATE,
  route_permit_number VARCHAR(100),
  route_permit_expiry DATE,
  tax_token_number VARCHAR(100),
  tax_token_expiry DATE,

  -- Maintenance Tracking
  last_service_date DATE,
  next_service_due_date DATE,
  next_service_due_km INTEGER,
  current_odometer_km INTEGER DEFAULT 0,

  -- Fuel Efficiency
  fuel_type VARCHAR(20) DEFAULT 'Diesel',        -- 'Diesel', 'CNG', 'Petrol', 'Electric'
  avg_fuel_efficiency DECIMAL(5,2),              -- KM per liter

  -- Purchase Information
  purchase_date DATE,
  purchase_price DECIMAL(12,2),
  manufacturer VARCHAR(100),
  model VARCHAR(100),
  year_of_manufacture INTEGER,

  -- Assignment
  assigned_route_id INTEGER REFERENCES routes(id) ON DELETE SET NULL,
  primary_driver_id INTEGER,                     -- FK to staff table (added later)

  -- Notes
  notes TEXT,

  -- Status flags
  is_active BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_seats CHECK (total_seats > 0 AND total_seats <= 100),
  CONSTRAINT valid_odometer CHECK (current_odometer_km >= 0)
);

CREATE INDEX idx_buses_operator ON buses(operator_id, operational_status);
CREATE INDEX idx_buses_registration ON buses(registration_number);
CREATE INDEX idx_buses_status ON buses(operational_status, is_active);
CREATE INDEX idx_buses_expiry_fitness ON buses(fitness_expiry_date) WHERE fitness_expiry_date IS NOT NULL;
CREATE INDEX idx_buses_expiry_insurance ON buses(insurance_expiry_date) WHERE insurance_expiry_date IS NOT NULL;

COMMENT ON TABLE buses IS 'Fleet inventory with registration, documents, and maintenance tracking';

-- ============================================
-- TABLE: BUS_MAINTENANCE_LOGS
-- ============================================
CREATE TABLE IF NOT EXISTS bus_maintenance_logs (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  bus_id INTEGER NOT NULL REFERENCES buses(id) ON DELETE CASCADE,

  -- Maintenance Details
  maintenance_type VARCHAR(50) NOT NULL,         -- 'routine', 'repair', 'breakdown', 'accident'
  description TEXT NOT NULL,
  cost DECIMAL(10,2) DEFAULT 0,

  -- Service Provider
  service_provider VARCHAR(100),
  mechanic_name VARCHAR(100),

  -- Tracking
  start_date TIMESTAMP NOT NULL,
  completion_date TIMESTAMP,
  status VARCHAR(20) DEFAULT 'scheduled',        -- 'scheduled', 'in_progress', 'completed', 'cancelled'

  -- Odometer Reading
  odometer_reading_km INTEGER,

  -- Parts Replaced
  parts_replaced JSONB DEFAULT '[]',             -- Array of {name, quantity, cost}

  -- Downtime Impact
  days_out_of_service INTEGER DEFAULT 0,

  -- Notes
  notes TEXT,

  -- Created by
  created_by_user_id INTEGER REFERENCES users(id),

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_maintenance_bus ON bus_maintenance_logs(bus_id, start_date DESC);
CREATE INDEX idx_maintenance_operator ON bus_maintenance_logs(operator_id, start_date DESC);
CREATE INDEX idx_maintenance_status ON bus_maintenance_logs(status);

COMMENT ON TABLE bus_maintenance_logs IS 'Comprehensive maintenance and repair history for buses';

-- ============================================
-- TABLE: FUEL_LOGS
-- ============================================
CREATE TABLE IF NOT EXISTS fuel_logs (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  bus_id INTEGER NOT NULL REFERENCES buses(id) ON DELETE CASCADE,

  -- Fuel Details
  fuel_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  fuel_quantity_liters DECIMAL(8,2) NOT NULL,
  cost_per_liter DECIMAL(8,2) NOT NULL,
  total_cost DECIMAL(10,2) NOT NULL,

  -- Odometer & Efficiency
  odometer_reading_km INTEGER NOT NULL,
  distance_since_last_refuel INTEGER,
  fuel_efficiency_kmpl DECIMAL(5,2),             -- Calculated

  -- Location & Payment
  fuel_station VARCHAR(100),
  location VARCHAR(100),
  payment_method VARCHAR(50),

  -- Filled by
  filled_by_staff_id INTEGER,                    -- FK to staff table

  -- Notes
  notes TEXT,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_fuel_bus ON fuel_logs(bus_id, fuel_date DESC);
CREATE INDEX idx_fuel_operator ON fuel_logs(operator_id, fuel_date DESC);

COMMENT ON TABLE fuel_logs IS 'Fuel consumption and efficiency tracking';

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
  photo_url VARCHAR(255),

  -- Employment Details
  staff_type VARCHAR(20) NOT NULL,               -- 'driver', 'conductor', 'counter', 'mechanic', 'supervisor'
  employee_id VARCHAR(50) UNIQUE NOT NULL,
  joining_date DATE NOT NULL,

  -- Current Status
  employment_status VARCHAR(20) DEFAULT 'active', -- 'active', 'on_leave', 'suspended', 'terminated'
  availability_status VARCHAR(20) DEFAULT 'available', -- 'available', 'on_duty', 'off_duty', 'on_leave'

  -- Salary & Payment
  salary_amount DECIMAL(10,2),
  salary_type VARCHAR(20) DEFAULT 'monthly',     -- 'monthly', 'daily', 'per_trip'
  commission_rate DECIMAL(5,2) DEFAULT 0,        -- For conductors/agents
  bank_account_number VARCHAR(50),
  bank_name VARCHAR(100),

  -- Documents (for Drivers)
  driving_license_number VARCHAR(50),
  license_type VARCHAR(20),                      -- 'Professional', 'Heavy', 'Light'
  license_expiry_date DATE,
  nid_number VARCHAR(20),
  medical_certificate_expiry DATE,

  -- Performance Tracking
  total_trips_assigned INTEGER DEFAULT 0,
  total_trips_completed INTEGER DEFAULT 0,
  on_time_percentage DECIMAL(5,2) DEFAULT 100,
  customer_rating DECIMAL(3,2) DEFAULT 5.0,

  -- Emergency Contact
  emergency_contact_name VARCHAR(100),
  emergency_contact_phone VARCHAR(20),
  emergency_contact_relation VARCHAR(50),

  -- Notes
  notes TEXT,
  skills JSONB DEFAULT '[]',                     -- Array of skill tags

  -- Status flags
  is_active BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_commission CHECK (commission_rate >= 0 AND commission_rate <= 100),
  CONSTRAINT valid_rating CHECK (customer_rating >= 0 AND customer_rating <= 5)
);

CREATE INDEX idx_staff_operator ON staff(operator_id, staff_type, employment_status);
CREATE INDEX idx_staff_type ON staff(staff_type, availability_status);
CREATE INDEX idx_staff_employee_id ON staff(employee_id);
CREATE INDEX idx_staff_license_expiry ON staff(license_expiry_date) WHERE license_expiry_date IS NOT NULL;

COMMENT ON TABLE staff IS 'All staff members: drivers, conductors, counter staff, mechanics';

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
  status VARCHAR(20) NOT NULL DEFAULT 'present', -- 'present', 'absent', 'late', 'half_day', 'on_leave'
  leave_type VARCHAR(30),                        -- 'sick', 'casual', 'annual', 'unpaid'

  -- Work Hours
  total_hours_worked DECIMAL(5,2),
  overtime_hours DECIMAL(5,2) DEFAULT 0,

  -- Location
  check_in_location VARCHAR(100),
  check_out_location VARCHAR(100),

  -- Notes
  remarks TEXT,

  -- Approved by
  approved_by_user_id INTEGER REFERENCES users(id),

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Unique constraint: One attendance record per staff per day
  CONSTRAINT unique_attendance_per_day UNIQUE(staff_id, attendance_date)
);

CREATE INDEX idx_attendance_staff ON staff_attendance(staff_id, attendance_date DESC);
CREATE INDEX idx_attendance_operator ON staff_attendance(operator_id, attendance_date DESC);
CREATE INDEX idx_attendance_status ON staff_attendance(status, attendance_date);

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
  assignment_status VARCHAR(20) DEFAULT 'assigned', -- 'assigned', 'confirmed', 'completed', 'no_show', 'replaced'

  -- Confirmation
  driver_confirmed BOOLEAN DEFAULT false,
  conductor_confirmed BOOLEAN DEFAULT false,
  confirmed_at TIMESTAMP,

  -- Tracking
  actual_departure_time TIMESTAMP,
  actual_arrival_time TIMESTAMP,

  -- Performance
  on_time_departure BOOLEAN,
  passenger_count INTEGER,
  issues_reported TEXT,

  -- Payment/Incentives
  driver_payment DECIMAL(10,2),
  conductor_payment DECIMAL(10,2),

  -- Created/Modified by
  assigned_by_user_id INTEGER REFERENCES users(id),

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints: Can't assign same person as driver and conductor
  CONSTRAINT different_driver_conductor CHECK (driver_id != conductor_id OR driver_id IS NULL OR conductor_id IS NULL)
);

CREATE INDEX idx_roster_trip ON duty_roster(trip_id);
CREATE INDEX idx_roster_driver ON duty_roster(driver_id);
CREATE INDEX idx_roster_conductor ON duty_roster(conductor_id);
CREATE INDEX idx_roster_operator_date ON duty_roster(operator_id, created_at DESC);

COMMENT ON TABLE duty_roster IS 'Driver and conductor assignments for each trip';

-- ============================================
-- TABLE: STAFF_LEAVE_REQUESTS
-- ============================================
CREATE TABLE IF NOT EXISTS staff_leave_requests (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,

  -- Leave Details
  leave_type VARCHAR(30) NOT NULL,               -- 'sick', 'casual', 'annual', 'emergency', 'unpaid'
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days INTEGER NOT NULL,

  -- Reason
  reason TEXT NOT NULL,

  -- Approval Status
  status VARCHAR(20) DEFAULT 'pending',          -- 'pending', 'approved', 'rejected', 'cancelled'
  approved_by_user_id INTEGER REFERENCES users(id),
  approval_remarks TEXT,
  approved_at TIMESTAMP,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_leave_dates CHECK (end_date >= start_date)
);

CREATE INDEX idx_leave_staff ON staff_leave_requests(staff_id, start_date DESC);
CREATE INDEX idx_leave_operator_status ON staff_leave_requests(operator_id, status, start_date);

COMMENT ON TABLE staff_leave_requests IS 'Staff leave applications and approvals';

-- ============================================
-- TABLE: STAFF_PERFORMANCE_REVIEWS
-- ============================================
CREATE TABLE IF NOT EXISTS staff_performance_reviews (
  id SERIAL PRIMARY KEY,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,

  -- Review Period
  review_period_start DATE NOT NULL,
  review_period_end DATE NOT NULL,

  -- Ratings (1-5 scale)
  punctuality_rating DECIMAL(3,2),
  professionalism_rating DECIMAL(3,2),
  safety_rating DECIMAL(3,2),
  customer_service_rating DECIMAL(3,2),
  overall_rating DECIMAL(3,2),

  -- Metrics
  total_trips_period INTEGER DEFAULT 0,
  on_time_trips INTEGER DEFAULT 0,
  customer_complaints INTEGER DEFAULT 0,
  customer_compliments INTEGER DEFAULT 0,

  -- Feedback
  strengths TEXT,
  areas_for_improvement TEXT,
  reviewer_comments TEXT,

  -- Reviewed by
  reviewed_by_user_id INTEGER REFERENCES users(id),

  -- Timestamps
  review_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_performance_staff ON staff_performance_reviews(staff_id, review_date DESC);
CREATE INDEX idx_performance_operator ON staff_performance_reviews(operator_id, review_date DESC);

COMMENT ON TABLE staff_performance_reviews IS 'Periodic performance evaluations for staff';

-- ============================================
-- UPDATE: Add FK from buses to staff
-- ============================================
ALTER TABLE buses
  ADD CONSTRAINT fk_buses_primary_driver
  FOREIGN KEY (primary_driver_id) REFERENCES staff(id) ON DELETE SET NULL;

-- ============================================
-- UPDATE: Add FK from fuel_logs to staff
-- ============================================
ALTER TABLE fuel_logs
  ADD CONSTRAINT fk_fuel_filled_by_staff
  FOREIGN KEY (filled_by_staff_id) REFERENCES staff(id) ON DELETE SET NULL;

-- ============================================
-- UPDATE: Modify trips table to reference buses
-- ============================================
DO $$
BEGIN
  -- Add bus_id column if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='trips' AND column_name='bus_id') THEN
    ALTER TABLE trips ADD COLUMN bus_id INTEGER REFERENCES buses(id) ON DELETE SET NULL;
    RAISE NOTICE '✅ Added bus_id to trips table';
  END IF;
END $$;

-- ============================================
-- TRIGGERS: Auto-update timestamps
-- ============================================
CREATE TRIGGER update_buses_updated_at BEFORE UPDATE ON buses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bus_maintenance_updated_at BEFORE UPDATE ON bus_maintenance_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_fuel_logs_updated_at BEFORE UPDATE ON fuel_logs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_attendance_updated_at BEFORE UPDATE ON staff_attendance
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_roster_updated_at BEFORE UPDATE ON duty_roster
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_leave_updated_at BEFORE UPDATE ON staff_leave_requests
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_performance_updated_at BEFORE UPDATE ON staff_performance_reviews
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
WHERE s.deleted_at IS NULL
GROUP BY s.operator_id, s.staff_type;

COMMENT ON VIEW staff_availability_summary IS 'Real-time staff availability by type';

-- ============================================
-- VIEWS: Fleet Status Summary
-- ============================================
CREATE OR REPLACE VIEW fleet_status_summary AS
SELECT
  b.operator_id,
  COUNT(*) FILTER (WHERE b.operational_status = 'active') as active_buses,
  COUNT(*) FILTER (WHERE b.operational_status = 'maintenance') as in_maintenance,
  COUNT(*) FILTER (WHERE b.operational_status = 'breakdown') as breakdown,
  COUNT(*) FILTER (WHERE b.operational_status = 'retired') as retired,
  COUNT(*) as total_buses,
  COUNT(*) FILTER (WHERE b.fitness_expiry_date < CURRENT_DATE + INTERVAL '30 days') as expiring_fitness_soon,
  COUNT(*) FILTER (WHERE b.insurance_expiry_date < CURRENT_DATE + INTERVAL '30 days') as expiring_insurance_soon
FROM buses b
WHERE b.deleted_at IS NULL
GROUP BY b.operator_id;

COMMENT ON VIEW fleet_status_summary IS 'Fleet operational status and document expiry alerts';

-- ============================================
-- VERIFICATION & SUMMARY
-- ============================================
DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Fleet & Staff Management Migration Completed!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '🚌 Fleet Management Tables:';
  RAISE NOTICE '   ✓ buses - Complete fleet inventory';
  RAISE NOTICE '   ✓ bus_maintenance_logs - Maintenance tracking';
  RAISE NOTICE '   ✓ fuel_logs - Fuel consumption tracking';
  RAISE NOTICE '';
  RAISE NOTICE '👥 Staff Management Tables:';
  RAISE NOTICE '   ✓ staff - All employee records';
  RAISE NOTICE '   ✓ staff_attendance - Daily attendance';
  RAISE NOTICE '   ✓ duty_roster - Trip assignments';
  RAISE NOTICE '   ✓ staff_leave_requests - Leave management';
  RAISE NOTICE '   ✓ staff_performance_reviews - Performance tracking';
  RAISE NOTICE '';
  RAISE NOTICE '📊 Summary Views Created:';
  RAISE NOTICE '   ✓ staff_availability_summary';
  RAISE NOTICE '   ✓ fleet_status_summary';
  RAISE NOTICE '';
  RAISE NOTICE '🔗 Relationships Established:';
  RAISE NOTICE '   ✓ trips.bus_id → buses.id';
  RAISE NOTICE '   ✓ buses.primary_driver_id → staff.id';
  RAISE NOTICE '   ✓ duty_roster → trips, staff';
  RAISE NOTICE '========================================';
END $$;

COMMIT;
