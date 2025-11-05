-- BusOps Database Migration #001
-- Creates the core tables for bus booking system
-- Run this file to set up your database schema

-- ============================================
-- TABLE 1: ROUTES
-- ============================================
-- Stores bus routes (origin to destination)

CREATE TABLE IF NOT EXISTS routes (
  -- Primary key (auto-incrementing ID)
  id SERIAL PRIMARY KEY,

  -- Route details
  origin VARCHAR(100) NOT NULL,           -- Starting city (e.g., "Dhaka")
  destination VARCHAR(100) NOT NULL,      -- Ending city (e.g., "Chittagong")
  distance_km INTEGER NOT NULL,           -- Distance in kilometers
  duration_hours DECIMAL(3,1) NOT NULL,   -- Travel time in hours (e.g., 6.5)
  base_price DECIMAL(10,2) NOT NULL,      -- Base ticket price in BDT

  -- Intermediate stops (stored as JSON array)
  -- Example: ["Comilla", "Feni", "Noakhali"]
  stops JSONB DEFAULT '[]',

  -- Status
  is_active BOOLEAN DEFAULT true,         -- Is this route currently operating?

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add comment to table
COMMENT ON TABLE routes IS 'Bus routes connecting cities';

-- ============================================
-- TABLE 2: TRIPS
-- ============================================
-- Scheduled departures on specific routes

CREATE TABLE IF NOT EXISTS trips (
  -- Primary key
  id SERIAL PRIMARY KEY,

  -- Foreign key to routes table
  route_id INTEGER NOT NULL REFERENCES routes(id) ON DELETE CASCADE,

  -- Schedule
  departure_time TIMESTAMP NOT NULL,      -- When bus departs
  arrival_time TIMESTAMP NOT NULL,        -- Expected arrival time

  -- Bus information
  bus_number VARCHAR(50) NOT NULL,        -- Bus registration (e.g., "Dhaka-Metro-Ga-11-1234")
  bus_type VARCHAR(50) DEFAULT 'Standard', -- Type: "AC", "Non-AC", "Sleeper", etc.

  -- Seat tracking
  total_seats INTEGER NOT NULL DEFAULT 40, -- Total seats in bus
  available_seats INTEGER NOT NULL DEFAULT 40, -- Seats currently available

  -- Status tracking
  -- Possible values: 'scheduled', 'in_progress', 'completed', 'cancelled'
  status VARCHAR(20) DEFAULT 'scheduled',

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_seats CHECK (available_seats >= 0 AND available_seats <= total_seats),
  CONSTRAINT valid_times CHECK (arrival_time > departure_time)
);

-- Add index for faster queries on route_id and departure_time
CREATE INDEX idx_trips_route_id ON trips(route_id);
CREATE INDEX idx_trips_departure_time ON trips(departure_time);
CREATE INDEX idx_trips_status ON trips(status);

COMMENT ON TABLE trips IS 'Scheduled bus trips on routes';

-- ============================================
-- TABLE 3: SEATS
-- ============================================
-- Individual seat tracking for each trip

CREATE TABLE IF NOT EXISTS seats (
  -- Primary key
  id SERIAL PRIMARY KEY,

  -- Foreign key to trips table
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,

  -- Seat details
  seat_number VARCHAR(10) NOT NULL,       -- Seat label (e.g., "A1", "B12")
  seat_type VARCHAR(20) DEFAULT 'standard', -- "window", "aisle", "sleeper", etc.

  -- Availability tracking
  is_available BOOLEAN DEFAULT true,      -- Can this seat be booked?
  is_blocked BOOLEAN DEFAULT false,       -- Temporarily held during checkout?
  blocked_until TIMESTAMP,                -- When does the block expire?

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Unique constraint: One trip can't have duplicate seat numbers
  CONSTRAINT unique_seat_per_trip UNIQUE(trip_id, seat_number)
);

-- Add indexes for faster queries
CREATE INDEX idx_seats_trip_id ON seats(trip_id);
CREATE INDEX idx_seats_available ON seats(is_available);

COMMENT ON TABLE seats IS 'Individual seat inventory for each trip';

-- ============================================
-- TABLE 4: BOOKINGS
-- ============================================
-- Passenger reservations

CREATE TABLE IF NOT EXISTS bookings (
  -- Primary key
  id SERIAL PRIMARY KEY,

  -- Unique booking reference for customers
  booking_reference VARCHAR(20) UNIQUE NOT NULL,

  -- Foreign keys
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
  seat_id INTEGER NOT NULL REFERENCES seats(id) ON DELETE RESTRICT,

  -- Passenger information
  passenger_name VARCHAR(100) NOT NULL,
  passenger_phone VARCHAR(20) NOT NULL,
  passenger_email VARCHAR(100),
  num_passengers INTEGER DEFAULT 1,       -- For group bookings

  -- Payment information
  total_price DECIMAL(10,2) NOT NULL,
  payment_status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'paid', 'failed', 'refunded'
  payment_method VARCHAR(50),             -- 'bkash', 'nagad', 'card', 'cash', etc.

  -- Booking status
  -- Possible values: 'pending', 'confirmed', 'cancelled', 'completed'
  booking_status VARCHAR(20) DEFAULT 'pending',

  -- Timestamps
  booked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Constraints
  CONSTRAINT valid_price CHECK (total_price > 0),
  CONSTRAINT valid_passengers CHECK (num_passengers > 0)
);

-- Add indexes for faster queries
CREATE INDEX idx_bookings_trip_id ON bookings(trip_id);
CREATE INDEX idx_bookings_reference ON bookings(booking_reference);
CREATE INDEX idx_bookings_status ON bookings(booking_status);
CREATE INDEX idx_bookings_passenger_phone ON bookings(passenger_phone);

COMMENT ON TABLE bookings IS 'Customer booking records';

-- ============================================
-- FUNCTIONS & TRIGGERS
-- ============================================

-- Function to update updated_at timestamp automatically
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to all tables
CREATE TRIGGER update_routes_updated_at BEFORE UPDATE ON routes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_trips_updated_at BEFORE UPDATE ON trips
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_seats_updated_at BEFORE UPDATE ON seats
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_bookings_updated_at BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- SUCCESS MESSAGE
-- ============================================

DO $$
BEGIN
  RAISE NOTICE '✅ BusOps database schema created successfully!';
  RAISE NOTICE '📊 Tables created: routes, trips, seats, bookings';
  RAISE NOTICE '🔗 Foreign keys and indexes established';
  RAISE NOTICE '⏰ Auto-update triggers activated';
END $$;
