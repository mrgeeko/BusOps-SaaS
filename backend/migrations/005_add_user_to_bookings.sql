-- Migration: Add user_id to bookings table
-- Links bookings to user accounts
-- Date: 2025-10-15

-- Add user_id column to bookings table
ALTER TABLE bookings ADD COLUMN user_id INTEGER;

-- Add foreign key constraint to users table
ALTER TABLE bookings ADD CONSTRAINT fk_bookings_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

-- Add index for faster user bookings queries
CREATE INDEX idx_bookings_user_id ON bookings(user_id);

-- Add index for user + status queries
CREATE INDEX idx_bookings_user_status ON bookings(user_id, booking_status);

COMMENT ON COLUMN bookings.user_id IS 'Foreign key to users table - tracks which user made the booking';
