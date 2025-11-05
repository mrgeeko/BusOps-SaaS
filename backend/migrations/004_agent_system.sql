-- ========================================
-- AGENT SYSTEM MIGRATION
-- Day 11: Agent Portal Database Schema
-- ========================================

-- 1. Add agent-specific columns to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS agent_code VARCHAR(20) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS agent_status VARCHAR(20) DEFAULT 'pending' CHECK (agent_status IN ('pending', 'active', 'suspended', 'inactive'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS commission_rate DECIMAL(5,2) DEFAULT 3.00; -- Default 3% commission
ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP;

-- Index for agent lookups
CREATE INDEX IF NOT EXISTS idx_users_agent_code ON users(agent_code);
CREATE INDEX IF NOT EXISTS idx_users_user_type ON users(user_type);

-- 2. Add agent tracking to bookings table
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS agent_id INTEGER REFERENCES users(id);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS agent_commission_amount DECIMAL(10,2) DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS agent_commission_paid BOOLEAN DEFAULT FALSE;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS agent_commission_paid_at TIMESTAMP;

-- Index for agent commission queries
CREATE INDEX IF NOT EXISTS idx_bookings_agent_id ON bookings(agent_id);
CREATE INDEX IF NOT EXISTS idx_bookings_agent_commission_paid ON bookings(agent_commission_paid);

-- 3. Create agent_commissions table for commission payment tracking
CREATE TABLE IF NOT EXISTS agent_commissions (
    id SERIAL PRIMARY KEY,

    -- Agent Info
    agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operator_id INTEGER REFERENCES operators(id) ON DELETE SET NULL,

    -- Commission Details
    booking_reference VARCHAR(20) NOT NULL,
    booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
    commission_amount DECIMAL(10,2) NOT NULL,
    commission_rate DECIMAL(5,2) NOT NULL,
    booking_amount DECIMAL(10,2) NOT NULL,

    -- Payment Status
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'cancelled')),
    paid_at TIMESTAMP,
    payment_reference VARCHAR(100),
    payment_method VARCHAR(50),

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Foreign key constraints
    UNIQUE(booking_id)
);

-- Indexes for agent commission queries
CREATE INDEX IF NOT EXISTS idx_agent_commissions_agent_id ON agent_commissions(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_commissions_status ON agent_commissions(status);
CREATE INDEX IF NOT EXISTS idx_agent_commissions_operator_id ON agent_commissions(operator_id);
CREATE INDEX IF NOT EXISTS idx_agent_commissions_created_at ON agent_commissions(created_at);

-- 4. Create agent_transactions table for payment history
CREATE TABLE IF NOT EXISTS agent_transactions (
    id SERIAL PRIMARY KEY,

    -- Agent Info
    agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Transaction Details
    transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('commission', 'withdrawal', 'adjustment', 'bonus')),
    amount DECIMAL(10,2) NOT NULL,
    balance_before DECIMAL(10,2) NOT NULL,
    balance_after DECIMAL(10,2) NOT NULL,

    -- Description & Reference
    description TEXT,
    reference VARCHAR(100),

    -- Related Records
    commission_ids INTEGER[], -- Array of commission IDs if bulk payment

    -- Payment Details
    payment_method VARCHAR(50),
    payment_reference VARCHAR(100),

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER REFERENCES users(id)
);

-- Indexes for transaction queries
CREATE INDEX IF NOT EXISTS idx_agent_transactions_agent_id ON agent_transactions(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_transactions_type ON agent_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_agent_transactions_created_at ON agent_transactions(created_at);

-- 5. Create agent_balance view for quick balance lookup
CREATE OR REPLACE VIEW agent_balances AS
SELECT
    u.id as agent_id,
    u.full_name as agent_name,
    u.email as agent_email,
    u.agent_code,
    u.agent_status,
    u.commission_rate,
    COALESCE(SUM(CASE WHEN ac.status = 'pending' THEN ac.commission_amount ELSE 0 END), 0) as pending_commission,
    COALESCE(SUM(CASE WHEN ac.status = 'approved' THEN ac.commission_amount ELSE 0 END), 0) as approved_commission,
    COALESCE(SUM(CASE WHEN ac.status = 'paid' THEN ac.commission_amount ELSE 0 END), 0) as total_paid,
    COALESCE(SUM(CASE WHEN ac.status IN ('pending', 'approved') THEN ac.commission_amount ELSE 0 END), 0) as current_balance,
    COUNT(CASE WHEN ac.status = 'pending' THEN 1 END) as pending_bookings,
    COUNT(CASE WHEN ac.status IN ('approved', 'paid') THEN 1 END) as total_bookings
FROM users u
LEFT JOIN agent_commissions ac ON u.id = ac.agent_id
WHERE u.user_type = 'agent'
GROUP BY u.id, u.full_name, u.email, u.agent_code, u.agent_status, u.commission_rate;

-- 6. Function to generate unique agent code
CREATE OR REPLACE FUNCTION generate_agent_code() RETURNS VARCHAR(20) AS $$
DECLARE
    new_code VARCHAR(20);
    code_exists BOOLEAN;
BEGIN
    LOOP
        -- Generate code: AGT-XXXXXX (6 random uppercase alphanumeric)
        new_code := 'AGT-' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 6));

        -- Check if code exists
        SELECT EXISTS(SELECT 1 FROM users WHERE agent_code = new_code) INTO code_exists;

        -- Exit loop if unique
        EXIT WHEN NOT code_exists;
    END LOOP;

    RETURN new_code;
END;
$$ LANGUAGE plpgsql;

-- 7. Function to calculate commission on booking
CREATE OR REPLACE FUNCTION calculate_agent_commission(
    p_booking_id INTEGER,
    p_agent_id INTEGER,
    p_booking_amount DECIMAL(10,2)
) RETURNS VOID AS $$
DECLARE
    v_commission_rate DECIMAL(5,2);
    v_commission_amount DECIMAL(10,2);
    v_operator_id INTEGER;
    v_booking_reference VARCHAR(20);
BEGIN
    -- Get agent's commission rate
    SELECT commission_rate INTO v_commission_rate
    FROM users
    WHERE id = p_agent_id AND user_type = 'agent' AND agent_status = 'active';

    IF v_commission_rate IS NULL THEN
        RAISE EXCEPTION 'Agent not found or inactive';
    END IF;

    -- Calculate commission amount
    v_commission_amount := ROUND((p_booking_amount * v_commission_rate / 100)::NUMERIC, 2);

    -- Get operator_id and booking_reference from booking
    SELECT operator_id, booking_reference INTO v_operator_id, v_booking_reference
    FROM bookings
    WHERE id = p_booking_id;

    -- Insert commission record
    INSERT INTO agent_commissions (
        agent_id,
        operator_id,
        booking_reference,
        booking_id,
        commission_amount,
        commission_rate,
        booking_amount,
        status
    ) VALUES (
        p_agent_id,
        v_operator_id,
        v_booking_reference,
        p_booking_id,
        v_commission_amount,
        v_commission_rate,
        p_booking_amount,
        'pending'
    );

    -- Update booking with commission info
    UPDATE bookings
    SET agent_id = p_agent_id,
        agent_commission_amount = v_commission_amount
    WHERE id = p_booking_id;

END;
$$ LANGUAGE plpgsql;

-- 8. Seed some demo agents for testing
INSERT INTO users (email, password_hash, full_name, phone, role, user_type, agent_code, agent_status, commission_rate, is_active, is_verified)
VALUES
    ('agent1@busops.com', '$2b$10$rZ3hqKX.z8mYvI0F/yJ7nO3qN4QXJ1Y4E8Z7pK2L9X0vY8W6M5R4S', 'Karim Ahmed', '+8801712345601', 'agent', 'agent', 'AGT-DEMO01', 'active', 3.00, true, true),
    ('agent2@busops.com', '$2b$10$rZ3hqKX.z8mYvI0F/yJ7nO3qN4QXJ1Y4E8Z7pK2L9X0vY8W6M5R4S', 'Rahim Khan', '+8801712345602', 'agent', 'agent', 'AGT-DEMO02', 'active', 3.50, true, true),
    ('agent3@busops.com', '$2b$10$rZ3hqKX.z8mYvI0F/yJ7nO3qN4QXJ1Y4E8Z7pK2L9X0vY8W6M5R4S', 'Fatima Begum', '+8801712345603', 'agent', 'agent', 'AGT-DEMO03', 'pending', 3.00, false, false)
ON CONFLICT (email) DO NOTHING;

-- Comments for documentation
COMMENT ON COLUMN users.agent_code IS 'Unique agent identifier (AGT-XXXXXX format)';
COMMENT ON COLUMN users.agent_status IS 'Agent approval status: pending, active, suspended, inactive';
COMMENT ON COLUMN users.commission_rate IS 'Agent commission percentage (e.g., 3.00 = 3%)';
COMMENT ON TABLE agent_commissions IS 'Tracks commission earnings per booking for agents';
COMMENT ON TABLE agent_transactions IS 'Records all financial transactions for agents (withdrawals, adjustments, etc.)';
COMMENT ON VIEW agent_balances IS 'Real-time view of agent commission balances and statistics';

-- Migration complete
SELECT 'Agent system migration completed successfully!' as status;
