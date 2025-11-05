-- Migration: Remove UNIQUE constraint from booking_reference
-- Reason: Multiple seats in one booking should share the same reference
-- Date: 2025-10-15

-- Drop the unique constraint on booking_reference
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_booking_reference_key;

-- Verify the constraint is removed
-- booking_reference can now be used for multiple rows (one per seat in a booking)
