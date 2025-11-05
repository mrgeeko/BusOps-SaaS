// Production Database Migration Script
// This script runs all SQL migrations in order to set up the production database

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

// Color codes for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function runMigrations() {
  // Create database client
  const client = new Client({
    connectionString: process.env.DATABASE_URL ||
      `postgresql://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`
  });

  try {
    log('\n========================================', 'cyan');
    log('🚀 BusOps Production Migration', 'cyan');
    log('========================================\n', 'cyan');

    // Connect to database
    log('📡 Connecting to database...', 'blue');
    await client.connect();
    log('✅ Connected successfully!\n', 'green');

    // Get all migration files
    const migrationsDir = path.join(__dirname, '../migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith('.sql'))
      .sort(); // Sort to ensure correct order

    if (files.length === 0) {
      log('⚠️  No migration files found!', 'yellow');
      return;
    }

    log(`Found ${files.length} migration file(s):\n`, 'blue');

    // Run each migration
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const filePath = path.join(migrationsDir, file);

      log(`[${i + 1}/${files.length}] Running: ${file}`, 'yellow');

      try {
        // Read SQL file
        const sql = fs.readFileSync(filePath, 'utf8');

        // Execute SQL
        await client.query(sql);

        log(`    ✅ Completed successfully\n`, 'green');
      } catch (error) {
        log(`    ❌ Failed: ${error.message}\n`, 'red');

        // Ask if we should continue or stop
        if (i < files.length - 1) {
          log(`⚠️  Migration failed. Stopping here.`, 'yellow');
          log(`   You may need to manually review the database state.`, 'yellow');
        }
        throw error;
      }
    }

    log('\n========================================', 'cyan');
    log('✅ All migrations completed successfully!', 'green');
    log('========================================\n', 'cyan');

    // Show table count
    const result = await client.query(`
      SELECT COUNT(*) as table_count
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `);

    log(`📊 Total tables created: ${result.rows[0].table_count}`, 'blue');

    // Show some stats
    const stats = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM routes) as routes,
        (SELECT COUNT(*) FROM trips) as trips,
        (SELECT COUNT(*) FROM users) as users,
        (SELECT COUNT(*) FROM bus_operators) as operators
    `);

    log('\n📈 Database Statistics:', 'blue');
    log(`   Routes: ${stats.rows[0].routes}`, 'cyan');
    log(`   Trips: ${stats.rows[0].trips}`, 'cyan');
    log(`   Users: ${stats.rows[0].users}`, 'cyan');
    log(`   Operators: ${stats.rows[0].operators}`, 'cyan');

  } catch (error) {
    log('\n❌ Migration failed:', 'red');
    log(`   ${error.message}`, 'red');

    if (error.stack) {
      log('\n📋 Stack trace:', 'yellow');
      console.log(error.stack);
    }

    process.exit(1);
  } finally {
    await client.end();
    log('\n🔌 Database connection closed\n', 'blue');
  }
}

// Run migrations
runMigrations().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});
