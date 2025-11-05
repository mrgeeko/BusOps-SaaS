/**
 * Test Multi-Seat Booking Function
 * Debug the parameter type mismatch
 */

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

async function testBookingFunction() {
    const client = await pool.connect();
    try {
        console.log('\n=== Testing create_multi_seat_booking Function ===\n');

        // Test parameters
        const operator_id = 1;  // Demo Bus Operator
        const trip_id = 2;
        const seat_ids = [43, 44];  // Two available seats (C1, D1)
        const passenger_names = null;  // Will use primary passenger for all
        const primary_passenger_name = 'Test Passenger';
        const primary_passenger_phone = '+8801712345678';
        const primary_passenger_email = 'test@example.com';
        const total_price = 1300.00;  // 650 * 2
        const payment_method = 'cash';

        console.log('Test Parameters:');
        console.log('  operator_id:', operator_id);
        console.log('  trip_id:', trip_id);
        console.log('  seat_ids:', seat_ids);
        console.log('  passenger_names:', passenger_names);
        console.log('  primary_passenger_name:', primary_passenger_name);
        console.log('  primary_passenger_phone:', primary_passenger_phone);
        console.log('  primary_passenger_email:', primary_passenger_email);
        console.log('  total_price:', total_price);
        console.log('  payment_method:', payment_method);
        console.log('');

        // Test 1: Direct SQL with explicit types
        console.log('Test 1: Direct SQL with explicit types...');
        try {
            await client.query('BEGIN');

            const result = await client.query(`
                SELECT * FROM create_multi_seat_booking(
                    $1::INTEGER,
                    $2::INTEGER,
                    $3::INTEGER[],
                    $4::TEXT[],
                    $5::VARCHAR(100),
                    $6::VARCHAR(20),
                    $7::VARCHAR(100),
                    $8::DECIMAL(10,2),
                    $9::VARCHAR(50)
                )
            `, [
                operator_id,
                trip_id,
                seat_ids,
                passenger_names,
                primary_passenger_name,
                primary_passenger_phone,
                primary_passenger_email,
                total_price,
                payment_method
            ]);

            console.log('✓ Test 1 PASSED');
            console.log('  Booking ID:', result.rows[0].booking_id);
            console.log('  Booking Reference:', result.rows[0].booking_reference);

            await client.query('ROLLBACK');
        } catch (error) {
            await client.query('ROLLBACK');
            console.log('✗ Test 1 FAILED:', error.message);
        }

        console.log('');

        // Test 2: Without explicit types (let PostgreSQL infer)
        console.log('Test 2: Without explicit types...');
        try {
            await client.query('BEGIN');

            const result = await client.query(`
                SELECT * FROM create_multi_seat_booking($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                operator_id,
                trip_id,
                seat_ids,
                passenger_names,
                primary_passenger_name,
                primary_passenger_phone,
                primary_passenger_email,
                total_price,
                payment_method
            ]);

            console.log('✓ Test 2 PASSED');
            console.log('  Booking ID:', result.rows[0].booking_id);
            console.log('  Booking Reference:', result.rows[0].booking_reference);

            await client.query('ROLLBACK');
        } catch (error) {
            await client.query('ROLLBACK');
            console.log('✗ Test 2 FAILED:', error.message);
        }

        console.log('');

        // Test 3: Check function signature
        console.log('Test 3: Checking function signature...');
        const signature = await client.query(`
            SELECT
                p.proname as function_name,
                pg_get_function_arguments(p.oid) as arguments,
                pg_get_function_result(p.oid) as return_type
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public' AND p.proname = 'create_multi_seat_booking'
        `);

        console.log('Function Signature:');
        console.log('  Name:', signature.rows[0].function_name);
        console.log('  Arguments:', signature.rows[0].arguments);
        console.log('  Returns:', signature.rows[0].return_type);

    } finally {
        client.release();
        await pool.end();
    }
}

testBookingFunction().catch(console.error);
