-- Migration: Create admin user
-- Creates a default admin account for managing the system
-- Date: 2025-10-15

-- Update existing users table to ensure role column exists with proper values
-- The role column should already exist from earlier migrations
UPDATE users SET role = 'user' WHERE role IS NULL OR role = '';

-- Create admin user (password will be hashed: 'admin123')
-- Password hash generated with bcrypt for 'admin123'
INSERT INTO users (full_name, email, phone, password_hash, role)
VALUES (
  'Admin User',
  'admin@busops.com',
  '+880-1700-000000',
  '$2b$10$rBqXj5LZ5KxN0K1JYYxQ5.GZ8YKXz4vZC.6Z2qH3Q0pQxJ5KjQ3yS',
  'admin'
)
ON CONFLICT (email) DO UPDATE
SET role = 'admin';

COMMENT ON COLUMN users.role IS 'User role: user, admin';
