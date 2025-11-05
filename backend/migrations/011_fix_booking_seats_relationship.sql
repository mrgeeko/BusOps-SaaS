-- ============================================
-- MIGRATION 011: Fix Booking-Seats Relationship
-- PRIORITY: HIGH - Enables multi-seat bookings
-- ============================================
-- This migration creates a proper many-to-many relationship
-- between bookings and seats, allowing group bookings

BEGIN;

-- ============================================
-- STEP 1: Create Junction Table
-- ============================================
CREATE TABLE IF NOT EXISTS booking_seats (
  -- Primary Key
  id SERIAL PRIMARY KEY,

  -- Foreign Keys
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id INTEGER NOT NULL REFERENCES seats(id) ON DELETE RESTRICT,
  operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

  -- Passenger Information (per seat)
  passenger_name VARCHAR(100),
  passenger_age INTEGER,
  passenger_gender VARCHAR(10) CHECK (passenger_gender IN ('male', 'female', 'other', NULL)),
  passenger_id_type VARCHAR(20),  -- 'nid', 'passport', 'driving_license'
  passenger_id_number VARCHAR(50),

  -- Seat Pricing (in case of dynamic pricing per seat)
  seat_price DECIMAL(10,2),

  -- Audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT unique_seat_per_booking UNIQUE(seat_id),  -- One seat can only be in one booking
  CONSTRAINT check_passenger_age CHECK (passenger_age IS NULL OR (passenger_age > 0 AND passenger_age < 150))
);

-- ============================================
-- STEP 2: Create Indexes
-- ============================================
DROP INDEX IF EXISTS idx_booking_seats_booking_id;
DROP INDEX IF EXISTS idx_booking_seats_seat_id;
DROP INDEX IF EXISTS idx_booking_seats_operator_id;
DROP INDEX IF EXISTS idx_booking_seats_booking_operator;
CREATE INDEX idx_booking_seats_booking_id ON booking_seats(booking_id);
CREATE INDEX idx_booking_seats_seat_id ON booking_seats(seat_id);
CREATE INDEX idx_booking_seats_operator_id ON booking_seats(operator_id);
CREATE INDEX idx_booking_seats_booking_operator ON booking_seats(booking_id, operator_id);

-- ============================================
-- STEP 3: Migrate Existing Data
-- ============================================
DO $$
DECLARE
  migrated_count INTEGER := 0;
BEGIN
  -- Only migrate if seat_id column exists in bookings
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'bookings' AND column_name = 'seat_id'
  ) THEN
    -- Insert existing booking-seat relationships
    INSERT INTO booking_seats (
      booking_id,
      seat_id,
      operator_id,
      passenger_name,
      seat_price,
      created_at
    )
    SELECT
      b.id,
      b.seat_id,
      b.operator_id,
      b.passenger_name,
      b.total_price,  -- Assuming single seat, total = seat price
      b.created_at
    FROM bookings b
    WHERE b.seat_id IS NOT NULL
    ON CONFLICT (seat_id) DO NOTHING;  -- Skip duplicates

    GET DIAGNOSTICS migrated_count = ROW_COUNT;
    RAISE NOTICE '✅ Migrated % existing booking-seat relationships', migrated_count;
  ELSE
    RAISE NOTICE 'ℹ️  No seat_id column in bookings - skipping migration';
  END IF;
END $$;

-- ============================================
-- STEP 4: Remove seat_id from bookings table
-- ============================================
DO $$
BEGIN
  -- Drop the old seat_id column
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'bookings' AND column_name = 'seat_id'
  ) THEN
    ALTER TABLE bookings DROP COLUMN seat_id;
    RAISE NOTICE '✅ Removed seat_id column from bookings table';
  ELSE
    RAISE NOTICE 'ℹ️  seat_id column already removed from bookings';
  END IF;

  -- Add num_seats column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'bookings' AND column_name = 'num_seats'
  ) THEN
    ALTER TABLE bookings ADD COLUMN num_seats INTEGER DEFAULT 1;
    RAISE NOTICE '✅ Added num_seats column to bookings table';
  END IF;
END $$;

-- ============================================
-- STEP 5: Create Helper Functions
-- ============================================

-- Function to get all seats for a booking
CREATE OR REPLACE FUNCTION get_booking_seats(p_booking_id INTEGER)
RETURNS TABLE (
  seat_id INTEGER,
  seat_number VARCHAR(10),
  passenger_name VARCHAR(100),
  seat_price DECIMAL(10,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    bs.seat_id,
    s.seat_number,
    bs.passenger_name,
    bs.seat_price
  FROM booking_seats bs
  JOIN seats s ON bs.seat_id = s.id
  WHERE bs.booking_id = p_booking_id
  ORDER BY s.seat_number;
END;
$$ LANGUAGE plpgsql;

-- Function to validate all seats belong to same trip
CREATE OR REPLACE FUNCTION validate_booking_seats()
RETURNS TRIGGER AS $$
DECLARE
  v_trip_id INTEGER;
  v_trip_count INTEGER;
BEGIN
  -- Get all unique trip_ids for seats in this booking
  SELECT COUNT(DISTINCT s.trip_id)
  INTO v_trip_count
  FROM booking_seats bs
  JOIN seats s ON bs.seat_id = s.id
  WHERE bs.booking_id = NEW.booking_id;

  -- Ensure all seats are from the same trip
  IF v_trip_count > 1 THEN
    RAISE EXCEPTION 'All seats in a booking must be from the same trip';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_validate_booking_seats ON booking_seats;
CREATE TRIGGER trigger_validate_booking_seats
  AFTER INSERT OR UPDATE ON booking_seats
  FOR EACH ROW
  EXECUTE FUNCTION validate_booking_seats();

-- ============================================
-- STEP 6: Update Trigger for Auto-Update Timestamps
-- ============================================
DROP TRIGGER IF EXISTS trigger_update_booking_seats_timestamp ON booking_seats;
CREATE TRIGGER trigger_update_booking_seats_timestamp
  BEFORE UPDATE ON booking_seats
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- STEP 7: Create View for Booking Details
-- ============================================
CREATE OR REPLACE VIEW booking_details AS
SELECT
  b.id as booking_id,
  b.booking_reference,
  b.operator_id,
  b.trip_id,
  b.passenger_name as primary_passenger,
  b.passenger_phone,
  b.passenger_email,
  b.num_seats,
  b.total_price,
  b.payment_status,
  b.payment_method,
  b.booking_status,
  b.booked_at,
  -- Trip details
  t.departure_time,
  t.arrival_time,
  t.bus_number,
  -- Route details
  r.origin,
  r.destination,
  -- Aggregated seat information
  string_agg(DISTINCT s.seat_number, ', ' ORDER BY s.seat_number) as seat_numbers,
  -- Passenger details (as JSON array)
  json_agg(
    json_build_object(
      'seat_number', s.seat_number,
      'passenger_name', bs.passenger_name,
      'passenger_age', bs.passenger_age,
      'seat_price', bs.seat_price
    ) ORDER BY s.seat_number
  ) as passengers
FROM bookings b
LEFT JOIN trips t ON b.trip_id = t.id
LEFT JOIN routes r ON t.route_id = r.id
LEFT JOIN booking_seats bs ON b.id = bs.booking_id
LEFT JOIN seats s ON bs.seat_id = s.id
GROUP BY
  b.id, b.booking_reference, b.operator_id, b.trip_id,
  b.passenger_name, b.passenger_phone, b.passenger_email,
  b.num_seats, b.total_price, b.payment_status, b.payment_method,
  b.booking_status, b.booked_at,
  t.departure_time, t.arrival_time, t.bus_number,
  r.origin, r.destination;

COMMENT ON VIEW booking_details IS 'Complete booking information including seats and passengers';

-- ============================================
-- STEP 8: Create Booking Creation Helper Function
-- ============================================
CREATE OR REPLACE FUNCTION create_multi_seat_booking(
  p_operator_id INTEGER,
  p_trip_id INTEGER,
  p_seat_ids INTEGER[],
  p_passenger_names TEXT[],
  p_primary_passenger_name VARCHAR(100),
  p_primary_passenger_phone VARCHAR(20),
  p_primary_passenger_email VARCHAR(100),
  p_total_price DECIMAL(10,2),
  p_payment_method VARCHAR(50)
) RETURNS TABLE (
  booking_id INTEGER,
  booking_reference VARCHAR(20)
) AS $$
DECLARE
  v_booking_id INTEGER;
  v_booking_ref VARCHAR(20);
  v_seat_id INTEGER;
  v_seat_price DECIMAL(10,2);
  v_passenger_name VARCHAR(100);
  i INTEGER;
BEGIN
  -- Generate unique booking reference
  v_booking_ref := 'BK-' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 10));

  -- Create booking record
  INSERT INTO bookings (
    operator_id,
    trip_id,
    booking_reference,
    passenger_name,
    passenger_phone,
    passenger_email,
    num_seats,
    total_price,
    payment_status,
    payment_method,
    booking_status
  ) VALUES (
    p_operator_id,
    p_trip_id,
    v_booking_ref,
    p_primary_passenger_name,
    p_primary_passenger_phone,
    p_primary_passenger_email,
    array_length(p_seat_ids, 1),
    p_total_price,
    'pending',
    p_payment_method,
    'pending'
  )
  RETURNING id INTO v_booking_id;

  -- Calculate price per seat
  v_seat_price := p_total_price / array_length(p_seat_ids, 1);

  -- Create booking_seats records
  FOR i IN 1..array_length(p_seat_ids, 1) LOOP
    v_seat_id := p_seat_ids[i];
    v_passenger_name := COALESCE(p_passenger_names[i], p_primary_passenger_name);

    INSERT INTO booking_seats (
      booking_id,
      seat_id,
      operator_id,
      passenger_name,
      seat_price
    ) VALUES (
      v_booking_id,
      v_seat_id,
      p_operator_id,
      v_passenger_name,
      v_seat_price
    );

    -- Mark seat as unavailable
    UPDATE seats
    SET is_available = false,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = v_seat_id;
  END LOOP;

  -- Update trip's available seats count
  UPDATE trips
  SET available_seats = available_seats - array_length(p_seat_ids, 1),
      updated_at = CURRENT_TIMESTAMP
  WHERE id = p_trip_id;

  -- Return booking details
  RETURN QUERY SELECT v_booking_id, v_booking_ref;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION create_multi_seat_booking IS 'Creates a booking with multiple seats atomically';

-- ============================================
-- STEP 9: Add Comments
-- ============================================
COMMENT ON TABLE booking_seats IS 'Junction table linking bookings to seats (many-to-many relationship)';
COMMENT ON COLUMN booking_seats.passenger_name IS 'Individual passenger name for this seat';
COMMENT ON COLUMN booking_seats.seat_price IS 'Price paid for this specific seat (supports dynamic pricing)';
COMMENT ON COLUMN bookings.num_seats IS 'Total number of seats in this booking';

-- ============================================
-- VERIFICATION & SUMMARY
-- ============================================
DO $$
DECLARE
  total_booking_seats INTEGER;
  total_bookings INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_booking_seats FROM booking_seats;
  SELECT COUNT(*) INTO total_bookings FROM bookings;

  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Booking-Seats Relationship Fixed!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '📊 Statistics:';
  RAISE NOTICE '   - Total Bookings: %', total_bookings;
  RAISE NOTICE '   - Booking-Seat Records: %', total_booking_seats;
  RAISE NOTICE '';
  RAISE NOTICE '🔑 Changes Applied:';
  RAISE NOTICE '   ✓ Created booking_seats junction table';
  RAISE NOTICE '   ✓ Migrated existing seat_id data';
  RAISE NOTICE '   ✓ Removed seat_id from bookings table';
  RAISE NOTICE '   ✓ Added num_seats to bookings';
  RAISE NOTICE '   ✓ Created helper functions';
  RAISE NOTICE '   ✓ Created booking_details view';
  RAISE NOTICE '';
  RAISE NOTICE '✨ New Capabilities:';
  RAISE NOTICE '   ✓ Group bookings (multiple seats)';
  RAISE NOTICE '   ✓ Individual passenger per seat';
  RAISE NOTICE '   ✓ Dynamic pricing per seat';
  RAISE NOTICE '   ✓ Atomic booking creation';
  RAISE NOTICE '========================================';
END $$;

COMMIT;
