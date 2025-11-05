-- BusOps Seed Data
-- Adds sample routes, trips, and seats for testing

-- ============================================
-- SEED ROUTES
-- ============================================
-- Popular bus routes in Bangladesh

INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, stops, is_active) VALUES
  ('Dhaka', 'Chittagong', 264, 6.0, 800.00, '["Comilla", "Feni"]', true),
  ('Dhaka', 'Sylhet', 244, 5.5, 750.00, '["Narsingdi", "Bhairab", "Habiganj"]', true),
  ('Dhaka', 'Cox''s Bazar', 400, 9.0, 1200.00, '["Comilla", "Feni", "Chittagong"]', true),
  ('Dhaka', 'Rajshahi', 257, 6.5, 850.00, '["Tangail", "Bogura"]', true),
  ('Dhaka', 'Khulna', 333, 7.0, 900.00, '["Faridpur", "Gopalganj", "Bagerhat"]', true),
  ('Chittagong', 'Cox''s Bazar', 152, 3.5, 600.00, '["Chakaria"]', true),
  ('Dhaka', 'Rangpur', 303, 7.5, 950.00, '["Tangail", "Bogura", "Gaibandha"]', true);

-- Display inserted routes
SELECT id, origin, destination, base_price FROM routes;

-- ============================================
-- SEED TRIPS
-- ============================================
-- Schedule trips for the next few days

-- Dhaka → Chittagong (Route 1) - Multiple daily trips
INSERT INTO trips (route_id, departure_time, arrival_time, bus_number, bus_type, total_seats, available_seats, status) VALUES
  (1, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '6 hours', CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '12 hours', 'Dhaka-Metro-Ga-11-1234', 'AC', 40, 40, 'scheduled'),
  (1, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '14 hours', CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '20 hours', 'Dhaka-Metro-Ga-11-5678', 'AC Sleeper', 36, 36, 'scheduled'),
  (1, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '22 hours', CURRENT_TIMESTAMP + INTERVAL '2 days' + INTERVAL '4 hours', 'Dhaka-Metro-Ga-11-9012', 'Non-AC', 44, 44, 'scheduled');

-- Dhaka → Sylhet (Route 2)
INSERT INTO trips (route_id, departure_time, arrival_time, bus_number, bus_type, total_seats, available_seats, status) VALUES
  (2, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '7 hours', CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '12 hours 30 minutes', 'Dhaka-Metro-Cha-12-3456', 'AC', 40, 40, 'scheduled'),
  (2, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '15 hours', CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '20 hours 30 minutes', 'Dhaka-Metro-Cha-12-7890', 'AC Sleeper', 32, 32, 'scheduled');

-- Dhaka → Cox's Bazar (Route 3)
INSERT INTO trips (route_id, departure_time, arrival_time, bus_number, bus_type, total_seats, available_seats, status) VALUES
  (3, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '20 hours', CURRENT_TIMESTAMP + INTERVAL '2 days' + INTERVAL '5 hours', 'Dhaka-Metro-Ka-13-1111', 'AC Sleeper', 36, 36, 'scheduled');

-- Dhaka → Rajshahi (Route 4)
INSERT INTO trips (route_id, departure_time, arrival_time, bus_number, bus_type, total_seats, available_seats, status) VALUES
  (4, CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '8 hours', CURRENT_TIMESTAMP + INTERVAL '1 day' + INTERVAL '14 hours 30 minutes', 'Dhaka-Metro-Ga-14-2222', 'AC', 40, 40, 'scheduled');

-- Display inserted trips
SELECT t.id, r.origin, r.destination, t.departure_time, t.bus_type, t.available_seats
FROM trips t
JOIN routes r ON t.route_id = r.id
ORDER BY t.departure_time;

-- ============================================
-- SEED SEATS
-- ============================================
-- Generate seats for each trip

-- Function to create seats for a trip
DO $$
DECLARE
  trip RECORD;
  seat_num INTEGER;
  seat_label VARCHAR(10);
  row_letter CHAR(1);
  row_num INTEGER;
BEGIN
  -- Loop through all trips
  FOR trip IN SELECT id, total_seats FROM trips LOOP

    -- Generate seats based on total_seats
    -- Standard layout: 4 seats per row (2-2 configuration)
    -- Rows labeled A, B, C, D...

    FOR seat_num IN 1..trip.total_seats LOOP
      -- Calculate row number and position
      row_num := ((seat_num - 1) / 4) + 1;
      row_letter := CASE ((seat_num - 1) % 4)
        WHEN 0 THEN 'A' -- Window left
        WHEN 1 THEN 'B' -- Aisle left
        WHEN 2 THEN 'C' -- Aisle right
        WHEN 3 THEN 'D' -- Window right
      END;

      -- Create seat label (e.g., "A1", "B1", "C1", "D1", "A2", etc.)
      seat_label := row_letter || row_num::TEXT;

      -- Determine seat type
      INSERT INTO seats (trip_id, seat_number, seat_type, is_available, is_blocked)
      VALUES (
        trip.id,
        seat_label,
        CASE
          WHEN row_letter IN ('A', 'D') THEN 'window'
          ELSE 'aisle'
        END,
        true,
        false
      );
    END LOOP;

    RAISE NOTICE '✅ Created % seats for trip %', trip.total_seats, trip.id;
  END LOOP;
END $$;

-- Display sample seats from first trip
SELECT trip_id, seat_number, seat_type, is_available
FROM seats
WHERE trip_id = 1
ORDER BY seat_number
LIMIT 12;

-- ============================================
-- SEED BOOKINGS (Sample)
-- ============================================
-- Create a few sample bookings to test with

-- Generate booking reference function
CREATE OR REPLACE FUNCTION generate_booking_reference()
RETURNS VARCHAR(20) AS $$
BEGIN
  RETURN 'BUS-' || UPPER(SUBSTR(MD5(RANDOM()::TEXT), 1, 8));
END;
$$ LANGUAGE plpgsql;

-- Book 2 seats on first trip
INSERT INTO bookings (
  booking_reference,
  trip_id,
  seat_id,
  passenger_name,
  passenger_phone,
  passenger_email,
  total_price,
  payment_status,
  payment_method,
  booking_status
) VALUES
  (
    generate_booking_reference(),
    1,
    (SELECT id FROM seats WHERE trip_id = 1 AND seat_number = 'A1'),
    'Abdul Rahman',
    '+8801712345678',
    'abdul@example.com',
    800.00,
    'paid',
    'bkash',
    'confirmed'
  ),
  (
    generate_booking_reference(),
    1,
    (SELECT id FROM seats WHERE trip_id = 1 AND seat_number = 'A2'),
    'Fatima Begum',
    '+8801798765432',
    'fatima@example.com',
    800.00,
    'paid',
    'nagad',
    'confirmed'
  );

-- Update seat availability
UPDATE seats
SET is_available = false
WHERE trip_id = 1 AND seat_number IN ('A1', 'A2');

-- Update trip available seats count
UPDATE trips
SET available_seats = available_seats - 2
WHERE id = 1;

-- Display bookings
SELECT
  b.booking_reference,
  b.passenger_name,
  r.origin || ' → ' || r.destination AS route,
  s.seat_number,
  b.total_price,
  b.booking_status
FROM bookings b
JOIN trips t ON b.trip_id = t.id
JOIN routes r ON t.route_id = r.id
JOIN seats s ON b.seat_id = s.id;

-- ============================================
-- SUMMARY
-- ============================================

DO $$
DECLARE
  route_count INTEGER;
  trip_count INTEGER;
  seat_count INTEGER;
  booking_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO route_count FROM routes;
  SELECT COUNT(*) INTO trip_count FROM trips;
  SELECT COUNT(*) INTO seat_count FROM seats;
  SELECT COUNT(*) INTO booking_count FROM bookings;

  RAISE NOTICE '';
  RAISE NOTICE '🎉 ========================================';
  RAISE NOTICE '✅ Sample data inserted successfully!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '📊 Routes:   %', route_count;
  RAISE NOTICE '🚌 Trips:    %', trip_count;
  RAISE NOTICE '💺 Seats:    %', seat_count;
  RAISE NOTICE '🎫 Bookings: %', booking_count;
  RAISE NOTICE '========================================';
  RAISE NOTICE '🚀 Your database is ready to use!';
  RAISE NOTICE '';
END $$;
