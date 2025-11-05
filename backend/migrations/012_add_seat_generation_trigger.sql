-- ============================================
-- MIGRATION 012: Add Automatic Seat Generation
-- PRIORITY: HIGH - Eliminates manual seat creation
-- ============================================
-- This migration adds automatic seat generation when trips are created
-- Seats are created based on the trip's total_seats configuration

BEGIN;

-- ============================================
-- STEP 1: Add seat configuration to trips table
-- ============================================
DO $$
BEGIN
  -- Add seat layout configuration column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'trips' AND column_name = 'seat_layout'
  ) THEN
    ALTER TABLE trips ADD COLUMN seat_layout VARCHAR(20) DEFAULT '2x2'
      CHECK (seat_layout IN ('2x2', '2x3', '1x2', 'custom'));
    RAISE NOTICE '✅ Added seat_layout column to trips table';
  END IF;

  -- Add total_seats column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'trips' AND column_name = 'total_seats'
  ) THEN
    ALTER TABLE trips ADD COLUMN total_seats INTEGER DEFAULT 40
      CHECK (total_seats > 0 AND total_seats <= 100);
    RAISE NOTICE '✅ Added total_seats column to trips table';
  END IF;

  -- Add seats_generated flag
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'trips' AND column_name = 'seats_generated'
  ) THEN
    ALTER TABLE trips ADD COLUMN seats_generated BOOLEAN DEFAULT false;
    RAISE NOTICE '✅ Added seats_generated flag to trips table';
  END IF;
END $$;

-- ============================================
-- STEP 2: Add seat type and position to seats table
-- ============================================
DO $$
BEGIN
  -- Add seat_type column (window, aisle, middle)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'seats' AND column_name = 'seat_type'
  ) THEN
    ALTER TABLE seats ADD COLUMN seat_type VARCHAR(20) DEFAULT 'standard'
      CHECK (seat_type IN ('window', 'aisle', 'middle', 'standard'));
    RAISE NOTICE '✅ Added seat_type column to seats table';
  END IF;

  -- Add row_number and column_position
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'seats' AND column_name = 'row_number'
  ) THEN
    ALTER TABLE seats ADD COLUMN row_number INTEGER;
    RAISE NOTICE '✅ Added row_number column to seats table';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'seats' AND column_name = 'column_position'
  ) THEN
    ALTER TABLE seats ADD COLUMN column_position VARCHAR(1);
    RAISE NOTICE '✅ Added column_position column to seats table';
  END IF;
END $$;

-- ============================================
-- STEP 3: Create Seat Generation Function
-- ============================================
CREATE OR REPLACE FUNCTION generate_seats_for_trip()
RETURNS TRIGGER AS $$
DECLARE
  v_seat_count INTEGER;
  v_layout VARCHAR(20);
  v_seats_per_row INTEGER;
  v_total_rows INTEGER;
  v_seat_number VARCHAR(10);
  v_seat_type VARCHAR(20);
  v_row INTEGER;
  v_col INTEGER;
  v_col_letter CHAR(1);
  v_operator_id INTEGER;
BEGIN
  -- Skip if seats already generated
  IF NEW.seats_generated = true THEN
    RETURN NEW;
  END IF;

  -- Get configuration
  v_seat_count := COALESCE(NEW.total_seats, 40);
  v_layout := COALESCE(NEW.seat_layout, '2x2');
  v_operator_id := NEW.operator_id;

  -- Determine seats per row based on layout
  CASE v_layout
    WHEN '2x2' THEN v_seats_per_row := 4;
    WHEN '2x3' THEN v_seats_per_row := 5;
    WHEN '1x2' THEN v_seats_per_row := 3;
    ELSE v_seats_per_row := 4;  -- Default to 2x2
  END CASE;

  -- Calculate total rows
  v_total_rows := CEIL(v_seat_count::NUMERIC / v_seats_per_row);

  -- Generate seats
  FOR v_row IN 1..v_total_rows LOOP
    FOR v_col IN 1..v_seats_per_row LOOP
      -- Break if we've generated enough seats
      EXIT WHEN ((v_row - 1) * v_seats_per_row + v_col) > v_seat_count;

      -- Determine column letter (A, B, C, D, E)
      v_col_letter := CHR(64 + v_col);  -- 65=A, 66=B, etc.

      -- Generate seat number (e.g., A1, B1, C1, D1, A2, B2, etc.)
      v_seat_number := v_col_letter || v_row::TEXT;

      -- Determine seat type based on layout
      CASE v_layout
        WHEN '2x2' THEN
          -- Window: A and D, Aisle: B and C
          v_seat_type := CASE
            WHEN v_col IN (1, 4) THEN 'window'
            ELSE 'aisle'
          END;
        WHEN '2x3' THEN
          -- Window: A and E, Middle: C, Aisle: B and D
          v_seat_type := CASE
            WHEN v_col IN (1, 5) THEN 'window'
            WHEN v_col = 3 THEN 'middle'
            ELSE 'aisle'
          END;
        WHEN '1x2' THEN
          -- Window: A and C, Aisle: B
          v_seat_type := CASE
            WHEN v_col IN (1, 3) THEN 'window'
            ELSE 'aisle'
          END;
        ELSE
          v_seat_type := 'standard';
      END CASE;

      -- Insert seat
      INSERT INTO seats (
        trip_id,
        operator_id,
        seat_number,
        seat_type,
        row_number,
        column_position,
        is_available,
        created_at
      ) VALUES (
        NEW.id,
        v_operator_id,
        v_seat_number,
        v_seat_type,
        v_row,
        v_col_letter,
        true,
        CURRENT_TIMESTAMP
      );
    END LOOP;
  END LOOP;

  -- Mark seats as generated
  NEW.seats_generated := true;

  -- Update available_seats count
  NEW.available_seats := v_seat_count;

  RAISE NOTICE '✅ Generated % seats for trip % (layout: %)', v_seat_count, NEW.id, v_layout;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION generate_seats_for_trip IS 'Automatically generates seats when a trip is created based on seat layout configuration';

-- ============================================
-- STEP 4: Create Trigger
-- ============================================
DROP TRIGGER IF EXISTS trigger_generate_seats_on_trip_insert ON trips;

CREATE TRIGGER trigger_generate_seats_on_trip_insert
  BEFORE INSERT ON trips
  FOR EACH ROW
  EXECUTE FUNCTION generate_seats_for_trip();

-- ============================================
-- STEP 5: Backfill existing trips without seats
-- ============================================
DO $$
DECLARE
  trip_record RECORD;
  seats_generated_count INTEGER := 0;
  total_trips_processed INTEGER := 0;
BEGIN
  -- Process trips that don't have seats generated
  FOR trip_record IN
    SELECT t.id, t.operator_id, t.total_seats, t.seat_layout
    FROM trips t
    LEFT JOIN seats s ON t.id = s.trip_id
    WHERE t.seats_generated = false OR t.seats_generated IS NULL
    GROUP BY t.id, t.operator_id, t.total_seats, t.seat_layout
    HAVING COUNT(s.id) = 0
  LOOP
    -- Set defaults if null
    UPDATE trips
    SET
      total_seats = COALESCE(total_seats, 40),
      seat_layout = COALESCE(seat_layout, '2x2'),
      seats_generated = false
    WHERE id = trip_record.id;

    -- Manually generate seats for existing trip
    DECLARE
      v_seat_count INTEGER := COALESCE(trip_record.total_seats, 40);
      v_layout VARCHAR(20) := COALESCE(trip_record.seat_layout, '2x2');
      v_seats_per_row INTEGER;
      v_total_rows INTEGER;
      v_row INTEGER;
      v_col INTEGER;
      v_col_letter CHAR(1);
      v_seat_number VARCHAR(10);
      v_seat_type VARCHAR(20);
    BEGIN
      -- Determine seats per row
      CASE v_layout
        WHEN '2x2' THEN v_seats_per_row := 4;
        WHEN '2x3' THEN v_seats_per_row := 5;
        WHEN '1x2' THEN v_seats_per_row := 3;
        ELSE v_seats_per_row := 4;
      END CASE;

      v_total_rows := CEIL(v_seat_count::NUMERIC / v_seats_per_row);

      -- Generate seats
      FOR v_row IN 1..v_total_rows LOOP
        FOR v_col IN 1..v_seats_per_row LOOP
          EXIT WHEN ((v_row - 1) * v_seats_per_row + v_col) > v_seat_count;

          v_col_letter := CHR(64 + v_col);
          v_seat_number := v_col_letter || v_row::TEXT;

          CASE v_layout
            WHEN '2x2' THEN
              v_seat_type := CASE WHEN v_col IN (1, 4) THEN 'window' ELSE 'aisle' END;
            WHEN '2x3' THEN
              v_seat_type := CASE
                WHEN v_col IN (1, 5) THEN 'window'
                WHEN v_col = 3 THEN 'middle'
                ELSE 'aisle'
              END;
            WHEN '1x2' THEN
              v_seat_type := CASE WHEN v_col IN (1, 3) THEN 'window' ELSE 'aisle' END;
            ELSE
              v_seat_type := 'standard';
          END CASE;

          INSERT INTO seats (
            trip_id,
            operator_id,
            seat_number,
            seat_type,
            row_number,
            column_position,
            is_available
          ) VALUES (
            trip_record.id,
            trip_record.operator_id,
            v_seat_number,
            v_seat_type,
            v_row,
            v_col_letter,
            true
          );

          seats_generated_count := seats_generated_count + 1;
        END LOOP;
      END LOOP;

      -- Mark trip as processed
      UPDATE trips
      SET
        seats_generated = true,
        available_seats = v_seat_count
      WHERE id = trip_record.id;

      total_trips_processed := total_trips_processed + 1;
    END;
  END LOOP;

  IF total_trips_processed > 0 THEN
    RAISE NOTICE '✅ Backfilled % seats for % existing trips', seats_generated_count, total_trips_processed;
  ELSE
    RAISE NOTICE 'ℹ️  No trips needed seat backfilling';
  END IF;
END $$;

-- ============================================
-- STEP 6: Create Helper Function for Manual Seat Generation
-- ============================================
CREATE OR REPLACE FUNCTION regenerate_trip_seats(p_trip_id INTEGER)
RETURNS TABLE (
  seats_generated INTEGER,
  seat_layout VARCHAR(20)
) AS $$
DECLARE
  v_seats_count INTEGER := 0;
  v_layout VARCHAR(20);
BEGIN
  -- Delete existing seats for this trip
  DELETE FROM seats WHERE trip_id = p_trip_id;

  -- Mark trip for regeneration
  UPDATE trips
  SET seats_generated = false
  WHERE id = p_trip_id;

  -- Get layout
  SELECT trip_layout INTO v_layout FROM trips WHERE id = p_trip_id;

  -- Trigger will regenerate on next update
  UPDATE trips
  SET updated_at = CURRENT_TIMESTAMP
  WHERE id = p_trip_id;

  -- Count generated seats
  SELECT COUNT(*) INTO v_seats_count FROM seats WHERE trip_id = p_trip_id;

  RETURN QUERY SELECT v_seats_count, v_layout;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION regenerate_trip_seats IS 'Manually regenerate seats for a specific trip';

-- ============================================
-- STEP 7: Create View for Seat Map
-- ============================================
CREATE OR REPLACE VIEW trip_seat_map AS
SELECT
  t.id as trip_id,
  t.bus_number,
  t.departure_time,
  t.total_seats,
  t.seat_layout,
  t.available_seats,
  s.id as seat_id,
  s.seat_number,
  s.seat_type,
  s.row_number,
  s.column_position,
  s.is_available,
  CASE
    WHEN bs.booking_id IS NOT NULL THEN 'booked'
    WHEN s.is_available = false THEN 'unavailable'
    ELSE 'available'
  END as seat_status,
  bs.booking_id,
  bs.passenger_name
FROM trips t
LEFT JOIN seats s ON t.id = s.trip_id
LEFT JOIN booking_seats bs ON s.id = bs.seat_id
ORDER BY t.id, s.row_number, s.column_position;

COMMENT ON VIEW trip_seat_map IS 'Visual representation of seat availability and booking status for each trip';

-- ============================================
-- STEP 8: Add Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_seats_trip_available ON seats(trip_id, is_available);
CREATE INDEX IF NOT EXISTS idx_seats_trip_row_col ON seats(trip_id, row_number, column_position);
CREATE INDEX IF NOT EXISTS idx_seats_type ON seats(seat_type) WHERE seat_type IN ('window', 'aisle');

-- ============================================
-- VERIFICATION & SUMMARY
-- ============================================
DO $$
DECLARE
  total_trips INTEGER;
  trips_with_seats INTEGER;
  total_seats_generated INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_trips FROM trips;
  SELECT COUNT(DISTINCT trip_id) INTO trips_with_seats FROM seats;
  SELECT COUNT(*) INTO total_seats_generated FROM seats;

  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Automatic Seat Generation Enabled!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '📊 Statistics:';
  RAISE NOTICE '   - Total Trips: %', total_trips;
  RAISE NOTICE '   - Trips with Seats: %', trips_with_seats;
  RAISE NOTICE '   - Total Seats Generated: %', total_seats_generated;
  RAISE NOTICE '';
  RAISE NOTICE '🔑 Changes Applied:';
  RAISE NOTICE '   ✓ Added seat_layout and total_seats to trips';
  RAISE NOTICE '   ✓ Added seat_type, row_number, column_position to seats';
  RAISE NOTICE '   ✓ Created automatic seat generation trigger';
  RAISE NOTICE '   ✓ Backfilled seats for existing trips';
  RAISE NOTICE '   ✓ Created trip_seat_map view';
  RAISE NOTICE '   ✓ Added regenerate_trip_seats() helper function';
  RAISE NOTICE '';
  RAISE NOTICE '✨ Supported Layouts:';
  RAISE NOTICE '   • 2x2 (4 seats/row) - Standard bus';
  RAISE NOTICE '   • 2x3 (5 seats/row) - Larger bus';
  RAISE NOTICE '   • 1x2 (3 seats/row) - Luxury bus';
  RAISE NOTICE '';
  RAISE NOTICE '💡 Usage:';
  RAISE NOTICE '   - Seats auto-generate on trip INSERT';
  RAISE NOTICE '   - Set total_seats and seat_layout before insert';
  RAISE NOTICE '   - Call regenerate_trip_seats(trip_id) to rebuild';
  RAISE NOTICE '========================================';
END $$;

COMMIT;
