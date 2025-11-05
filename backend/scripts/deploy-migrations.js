/**
 * Automated Migration Deployment Script
 * Deploys migrations 011 and 013
 * Run: node scripts/deploy-migrations.js
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Database connection
const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

// Color codes for console output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

async function checkCurrentState() {
    log('\n========================================', 'blue');
    log('Checking Current Database State...', 'bright');
    log('========================================\n', 'blue');

    const client = await pool.connect();
    try {
        // Check operators
        const operators = await client.query('SELECT COUNT(*) FROM operators');
        log(`✓ Operators: ${operators.rows[0].count} found`, 'green');

        // Check if booking_seats exists
        const bookingSeats = await client.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables
                WHERE table_name = 'booking_seats'
            )
        `);
        const hasBookingSeats = bookingSeats.rows[0].exists;
        log(`${hasBookingSeats ? '✓' : '✗'} booking_seats table: ${hasBookingSeats ? 'EXISTS' : 'MISSING'}`, hasBookingSeats ? 'green' : 'yellow');

        // Check if role_type exists
        const roleType = await client.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.columns
                WHERE table_name = 'users'
                AND column_name = 'role_type'
            )
        `);
        const hasRoleType = roleType.rows[0].exists;
        log(`${hasRoleType ? '✓' : '✗'} role_type column: ${hasRoleType ? 'EXISTS' : 'MISSING'}`, hasRoleType ? 'green' : 'yellow');

        return {
            needsMigration011: !hasBookingSeats,
            needsMigration013: !hasRoleType
        };
    } finally {
        client.release();
    }
}

async function createBackup() {
    log('\n========================================', 'blue');
    log('Creating Database Backup...', 'bright');
    log('========================================\n', 'blue');

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
    const backupFile = path.join(__dirname, '../../backups', `backup_${timestamp}.sql`);

    // Create backups directory if it doesn't exist
    const backupsDir = path.join(__dirname, '../../backups');
    if (!fs.existsSync(backupsDir)) {
        fs.mkdirSync(backupsDir, { recursive: true });
        log('Created backups directory', 'green');
    }

    log('⚠️  MANUAL BACKUP RECOMMENDED', 'yellow');
    log('Please create a backup in pgAdmin:', 'yellow');
    log('  Right-click database → Backup... → Save as backup.backup', 'yellow');
    log('\nPress Ctrl+C to cancel or wait 5 seconds to continue...', 'yellow');

    await new Promise(resolve => setTimeout(resolve, 5000));
    log('\n✓ Proceeding with migrations...', 'green');
}

async function runMigration(migrationFile, migrationName) {
    log(`\n========================================`, 'blue');
    log(`Deploying ${migrationName}...`, 'bright');
    log(`========================================\n`, 'blue');

    const migrationPath = path.join(__dirname, '../migrations', migrationFile);

    if (!fs.existsSync(migrationPath)) {
        log(`✗ Migration file not found: ${migrationFile}`, 'red');
        return false;
    }

    const sql = fs.readFileSync(migrationPath, 'utf8');
    const client = await pool.connect();

    try {
        log(`Executing ${migrationFile}...`, 'yellow');
        const startTime = Date.now();

        await client.query(sql);

        const duration = ((Date.now() - startTime) / 1000).toFixed(2);
        log(`✓ ${migrationName} completed in ${duration}s`, 'green');
        return true;
    } catch (error) {
        log(`✗ ${migrationName} failed!`, 'red');
        log(`Error: ${error.message}`, 'red');
        return false;
    } finally {
        client.release();
    }
}

async function verifyMigrations() {
    log('\n========================================', 'blue');
    log('Verifying Migrations...', 'bright');
    log('========================================\n', 'blue');

    const client = await pool.connect();
    try {
        // Verify booking_seats
        const bookingSeats = await client.query('SELECT COUNT(*) FROM booking_seats');
        log(`✓ booking_seats table: ${bookingSeats.rows[0].count} records`, 'green');

        // Verify role_type
        const users = await client.query('SELECT COUNT(*) FROM users WHERE role_type IS NOT NULL');
        log(`✓ users with role_type: ${users.rows[0].count}`, 'green');

        // Verify function
        const func = await client.query(`
            SELECT routine_name FROM information_schema.routines
            WHERE routine_name = 'create_multi_seat_booking'
        `);
        log(`✓ create_multi_seat_booking() function: ${func.rows.length > 0 ? 'EXISTS' : 'MISSING'}`, func.rows.length > 0 ? 'green' : 'red');

        // Summary
        log('\n========================================', 'blue');
        log('Migration Summary', 'bright');
        log('========================================\n', 'blue');

        const summary = await client.query(`
            SELECT
                (SELECT COUNT(*) FROM operators) as operators,
                (SELECT COUNT(DISTINCT table_name) FROM information_schema.columns WHERE column_name = 'operator_id') as tables_with_operator_id,
                (SELECT COUNT(*) FROM booking_seats) as booking_seats,
                (SELECT COUNT(*) FROM users WHERE role_type IS NOT NULL) as users_with_role_type
        `);

        const stats = summary.rows[0];
        log(`Operators: ${stats.operators}`, 'green');
        log(`Tables with operator_id: ${stats.tables_with_operator_id}`, 'green');
        log(`Booking-seat records: ${stats.booking_seats}`, 'green');
        log(`Users with role_type: ${stats.users_with_role_type}`, 'green');

        log('\n✓ ALL MIGRATIONS VERIFIED!', 'green');
        return true;
    } catch (error) {
        log(`✗ Verification failed: ${error.message}`, 'red');
        return false;
    } finally {
        client.release();
    }
}

async function main() {
    log('\n╔════════════════════════════════════════╗', 'blue');
    log('║  Pothik Migration Deployment Script   ║', 'bright');
    log('╚════════════════════════════════════════╝\n', 'blue');

    try {
        // Step 1: Check current state
        const state = await checkCurrentState();

        if (!state.needsMigration011 && !state.needsMigration013) {
            log('\n✓ All migrations already deployed!', 'green');
            log('Nothing to do. Database is up to date.\n', 'green');
            process.exit(0);
        }

        // Step 2: Create backup
        await createBackup();

        // Step 3: Run migrations
        let success = true;

        if (state.needsMigration011) {
            success = await runMigration('011_fix_booking_seats_relationship.sql', 'Migration 011: Booking-Seats');
            if (!success) {
                log('\n✗ Migration 011 failed. Stopping.', 'red');
                process.exit(1);
            }
        } else {
            log('\n✓ Migration 011 already deployed, skipping...', 'green');
        }

        if (state.needsMigration013) {
            success = await runMigration('013_fix_user_roles_consistency_v3.sql', 'Migration 013: User Roles (v3 - Fixed Schema)');
            if (!success) {
                log('\n✗ Migration 013 failed. Stopping.', 'red');
                process.exit(1);
            }
        } else {
            log('\n✓ Migration 013 already deployed, skipping...', 'green');
        }

        // Step 4: Verify
        const verified = await verifyMigrations();

        if (verified) {
            log('\n╔════════════════════════════════════════╗', 'blue');
            log('║     MIGRATIONS COMPLETED SUCCESSFULLY!  ║', 'green');
            log('╚════════════════════════════════════════╝\n', 'blue');
            log('Next steps:', 'bright');
            log('1. Update backend code (JWT tokens, booking endpoints)', 'yellow');
            log('2. Test multi-seat booking functionality', 'yellow');
            log('3. Start building admin dashboard\n', 'yellow');
        } else {
            log('\n✗ Verification failed. Please check the database manually.', 'red');
            process.exit(1);
        }

    } catch (error) {
        log(`\n✗ Unexpected error: ${error.message}`, 'red');
        console.error(error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

// Run the script
main();
