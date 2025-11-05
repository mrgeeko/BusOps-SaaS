-- Migration: Create users table for authentication
-- Date: 2025-10-15

-- ============================================
-- TABLE: USERS
-- ============================================
-- User accounts for authentication and authorization

CREATE TABLE IF NOT EXISTS users (
  -- Primary key
  id SERIAL PRIMARY KEY,

  -- User credentials
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,  -- bcrypt hashed password

  -- User profile information
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20),

  -- User role and status
  role VARCHAR(20) DEFAULT 'customer',  -- 'customer', 'admin', 'operator'
  is_active BOOLEAN DEFAULT true,       -- Can user login?
  is_verified BOOLEAN DEFAULT false,    -- Email verified?

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP
);

-- Add indexes for faster queries
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_is_active ON users(is_active);

-- Add trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_users_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION update_users_updated_at();

COMMENT ON TABLE users IS 'User accounts for authentication and authorization';
COMMENT ON COLUMN users.password_hash IS 'bcrypt hashed password - NEVER store plain text passwords!';
COMMENT ON COLUMN users.role IS 'User role: customer (default), admin, operator';
COMMENT ON COLUMN users.is_active IS 'Can user login? Set to false to disable account';
COMMENT ON COLUMN users.is_verified IS 'Has user verified their email address?';
