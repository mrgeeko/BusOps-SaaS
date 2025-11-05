const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

async function runMigration() {
    try {
        console.log('🔄 Running migration: Create payments table...\n');

        const migrationPath = path.join(__dirname, '../migrations/008_create_payments_table.sql');
        const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

        await pool.query(migrationSQL);

        console.log('✅ Successfully created payments table!');
        console.log('📊 Table structure:');
        console.log('   - payment_id (unique identifier)');
        console.log('   - booking_reference (linked to bookings)');
        console.log('   - amount, currency');
        console.log('   - gateway (sslcommerz, stripe, etc.)');
        console.log('   - status (pending, completed, failed, refunded)');
        console.log('   - payment_method, card details');
        console.log('   - timestamps and metadata');

        // Verify table creation
        const result = await pool.query(`
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_name = 'payments'
            ORDER BY ordinal_position;
        `);

        console.log('\n📋 Columns created:');
        result.rows.forEach(row => {
            console.log(`   - ${row.column_name}: ${row.data_type}`);
        });

    } catch (error) {
        console.error('❌ Error running migration:', error);
        throw error;
    } finally {
        await pool.end();
    }
}

runMigration();
