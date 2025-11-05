const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function migrateMultiTenancy() {
  const client = await pool.connect();

  try {
    console.log('🚀 Starting Multi-Tenancy Migration...\n');

    // Start transaction
    await client.query('BEGIN');

    // ========================================
    // STEP 1: Create operators table
    // ========================================
    console.log('📝 Step 1: Creating operators table...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS operators (
        id SERIAL PRIMARY KEY,

        -- Basic Info
        company_name VARCHAR(255) NOT NULL,
        subdomain VARCHAR(100) UNIQUE NOT NULL,
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'inactive')),

        -- Contact Info
        contact_name VARCHAR(255) NOT NULL,
        contact_email VARCHAR(255) UNIQUE NOT NULL,
        contact_phone VARCHAR(20) NOT NULL,
        address TEXT,

        -- Branding
        logo_url TEXT,
        primary_color VARCHAR(7) DEFAULT '#007bff',
        secondary_color VARCHAR(7) DEFAULT '#6c757d',
        company_tagline VARCHAR(255),

        -- Business Info
        business_registration_no VARCHAR(100),
        tax_id VARCHAR(100),

        -- Subscription
        subscription_plan VARCHAR(50) DEFAULT 'trial' CHECK (subscription_plan IN ('trial', 'basic', 'premium', 'enterprise')),
        subscription_status VARCHAR(20) DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'suspended', 'cancelled')),
        subscription_start_date DATE,
        subscription_end_date DATE,

        -- Commission & Pricing
        platform_commission_percentage DECIMAL(5,2) DEFAULT 5.00,
        agent_commission_percentage DECIMAL(5,2) DEFAULT 3.00,

        -- Settings
        settings JSONB DEFAULT '{
          "currency": "BDT",
          "timezone": "Asia/Dhaka",
          "language": "en",
          "sms_notifications": true,
          "email_notifications": true,
          "allow_cash_bookings": true,
          "require_passenger_id": false,
          "cancellation_allowed": true,
          "cancellation_hours_before": 24,
          "refund_percentage": 90
        }'::jsonb,

        -- Metadata
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        approved_by INTEGER REFERENCES users(id),
        approved_at TIMESTAMP
      );
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_operators_subdomain ON operators(subdomain)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_operators_status ON operators(status)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_operators_subscription_status ON operators(subscription_status)');

    console.log('✅ Operators table created\n');

    // ========================================
    // STEP 2: Create buses table
    // ========================================
    console.log('📝 Step 2: Creating buses table...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS buses (
        id SERIAL PRIMARY KEY,
        operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

        -- Bus Details
        bus_number VARCHAR(50) NOT NULL,
        registration_no VARCHAR(50) UNIQUE NOT NULL,
        bus_type VARCHAR(50) NOT NULL CHECK (bus_type IN ('AC', 'Non-AC', 'AC Sleeper', 'AC Business')),

        -- Capacity
        total_seats INTEGER NOT NULL,
        seat_layout JSONB,

        -- Status
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'inactive')),

        -- Features
        amenities TEXT[],

        -- GPS Tracking (for future)
        gps_device_id VARCHAR(100),

        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

        UNIQUE(operator_id, bus_number)
      );
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_buses_operator_id ON buses(operator_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_buses_status ON buses(status)');

    console.log('✅ Buses table created\n');

    // ========================================
    // STEP 3: Update users table
    // ========================================
    console.log('📝 Step 3: Updating users table...');

    // Add operator_id column if it doesn't exist
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'operator_id'
        ) THEN
          ALTER TABLE users ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    // Add user_type column if it doesn't exist
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'users' AND column_name = 'user_type'
        ) THEN
          ALTER TABLE users ADD COLUMN user_type VARCHAR(50) DEFAULT 'passenger'
            CHECK (user_type IN ('super_admin', 'operator_admin', 'agent', 'passenger'));
        END IF;
      END $$;
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_users_operator_id ON users(operator_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_users_user_type ON users(user_type)');

    // Update existing admin users to super_admin
    await client.query(`
      UPDATE users SET user_type = 'super_admin' WHERE role = 'admin';
    `);

    console.log('✅ Users table updated\n');

    // ========================================
    // STEP 4: Create default demo operator
    // ========================================
    console.log('📝 Step 4: Creating default demo operator...');

    const operatorResult = await client.query(`
      INSERT INTO operators (
        company_name,
        subdomain,
        status,
        contact_name,
        contact_email,
        contact_phone,
        subscription_plan,
        subscription_status,
        subscription_start_date,
        primary_color,
        secondary_color,
        company_tagline
      ) VALUES (
        'Demo Bus Operator',
        'demo',
        'active',
        'Demo Admin',
        'admin@demo.com',
        '01700000000',
        'premium',
        'active',
        CURRENT_DATE,
        '#007bff',
        '#6c757d',
        'Your Trusted Travel Partner'
      )
      ON CONFLICT (subdomain) DO NOTHING
      RETURNING id;
    `);

    const defaultOperatorId = operatorResult.rows.length > 0 ? operatorResult.rows[0].id : 1;
    console.log(`✅ Default operator created (ID: ${defaultOperatorId})\n`);

    // ========================================
    // STEP 5: Add operator_id to existing tables
    // ========================================
    console.log('📝 Step 5: Adding operator_id to existing tables...');

    // Routes
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'routes' AND column_name = 'operator_id'
        ) THEN
          ALTER TABLE routes ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;
          UPDATE routes SET operator_id = ${defaultOperatorId} WHERE operator_id IS NULL;
        END IF;
      END $$;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_routes_operator_id ON routes(operator_id)');
    console.log('  ✅ Routes table updated');

    // Trips
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'trips' AND column_name = 'operator_id'
        ) THEN
          ALTER TABLE trips ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;
          UPDATE trips SET operator_id = ${defaultOperatorId} WHERE operator_id IS NULL;
        END IF;
      END $$;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_trips_operator_id ON trips(operator_id)');
    console.log('  ✅ Trips table updated');

    // Seats
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'seats' AND column_name = 'operator_id'
        ) THEN
          ALTER TABLE seats ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;
          UPDATE seats SET operator_id = ${defaultOperatorId} WHERE operator_id IS NULL;
        END IF;
      END $$;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_seats_operator_id ON seats(operator_id)');
    console.log('  ✅ Seats table updated');

    // Bookings
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'bookings' AND column_name = 'operator_id'
        ) THEN
          ALTER TABLE bookings ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;
          UPDATE bookings SET operator_id = ${defaultOperatorId} WHERE operator_id IS NULL;
        END IF;
      END $$;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_bookings_operator_id ON bookings(operator_id)');
    console.log('  ✅ Bookings table updated');

    // Payments
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'payments' AND column_name = 'operator_id'
        ) THEN
          ALTER TABLE payments ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;
          UPDATE payments SET operator_id = ${defaultOperatorId} WHERE operator_id IS NULL;
        END IF;
      END $$;
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_payments_operator_id ON payments(operator_id)');
    console.log('  ✅ Payments table updated\n');

    // ========================================
    // STEP 6: Create agent_operators table
    // ========================================
    console.log('📝 Step 6: Creating agent_operators table...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS agent_operators (
        id SERIAL PRIMARY KEY,
        agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

        -- Commission
        commission_percentage DECIMAL(5,2) DEFAULT 3.00,

        -- Status
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'terminated')),

        -- Metadata
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        approved_by INTEGER REFERENCES users(id),

        UNIQUE(agent_id, operator_id)
      );
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_agent_operators_agent_id ON agent_operators(agent_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_agent_operators_operator_id ON agent_operators(operator_id)');

    console.log('✅ Agent_operators table created\n');

    // ========================================
    // STEP 7: Create agent_bookings table
    // ========================================
    console.log('📝 Step 7: Creating agent_bookings table...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS agent_bookings (
        id SERIAL PRIMARY KEY,
        booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

        -- Commission
        commission_percentage DECIMAL(5,2) NOT NULL,
        commission_amount DECIMAL(10,2) NOT NULL,

        -- Payout tracking
        payout_status VARCHAR(20) DEFAULT 'pending' CHECK (payout_status IN ('pending', 'paid', 'cancelled')),
        payout_date DATE,
        payout_reference VARCHAR(100),

        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

        UNIQUE(booking_id)
      );
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_agent_bookings_agent_id ON agent_bookings(agent_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_agent_bookings_operator_id ON agent_bookings(operator_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_agent_bookings_payout_status ON agent_bookings(payout_status)');

    console.log('✅ Agent_bookings table created\n');

    // ========================================
    // STEP 8: Create composite indexes for performance
    // ========================================
    console.log('📝 Step 8: Creating composite indexes...');

    await client.query('CREATE INDEX IF NOT EXISTS idx_trips_operator_route ON trips(operator_id, route_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_bookings_operator_status ON bookings(operator_id, booking_status)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_trips_operator_departure ON trips(operator_id, departure_time)');

    console.log('✅ Composite indexes created\n');

    // Commit transaction
    await client.query('COMMIT');

    console.log('✅ ========================================');
    console.log('✅ Multi-Tenancy Migration Complete!');
    console.log('✅ ========================================\n');

    // Show summary
    const stats = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM operators) as operators_count,
        (SELECT COUNT(*) FROM routes WHERE operator_id IS NOT NULL) as routes_with_operator,
        (SELECT COUNT(*) FROM trips WHERE operator_id IS NOT NULL) as trips_with_operator,
        (SELECT COUNT(*) FROM bookings WHERE operator_id IS NOT NULL) as bookings_with_operator,
        (SELECT COUNT(*) FROM users WHERE user_type = 'super_admin') as super_admins_count
    `);

    console.log('📊 Migration Summary:');
    console.log(`   - Operators: ${stats.rows[0].operators_count}`);
    console.log(`   - Routes with operator: ${stats.rows[0].routes_with_operator}`);
    console.log(`   - Trips with operator: ${stats.rows[0].trips_with_operator}`);
    console.log(`   - Bookings with operator: ${stats.rows[0].bookings_with_operator}`);
    console.log(`   - Super Admins: ${stats.rows[0].super_admins_count}\n`);

    console.log('🎉 Your BusOps platform is now multi-tenant!');
    console.log('📝 Next steps:');
    console.log('   1. Update backend API to use operator_id filtering');
    console.log('   2. Implement subdomain routing');
    console.log('   3. Create operator registration flow');
    console.log('   4. Test with multiple operators\n');

  } catch (error) {
    // Rollback on error
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run migration
migrateMultiTenancy()
  .then(() => {
    console.log('✅ Migration script completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration script failed:', error);
    process.exit(1);
  });
