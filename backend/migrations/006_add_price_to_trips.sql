-- Migration: Add price column to trips table
-- This allows each trip/bus to have its own individual price
-- Date: 2025-10-15

-- Add price column to trips table
ALTER TABLE trips ADD COLUMN price DECIMAL(10,2);

-- Copy existing prices from routes table as default values
UPDATE trips
SET price = routes.base_price
FROM routes
WHERE trips.route_id = routes.id;

-- Make price column NOT NULL now that we have values
ALTER TABLE trips ALTER COLUMN price SET NOT NULL;

-- Add check constraint to ensure price is positive
ALTER TABLE trips ADD CONSTRAINT check_price_positive CHECK (price > 0);

COMMENT ON COLUMN trips.price IS 'Individual price for this specific trip/bus';
