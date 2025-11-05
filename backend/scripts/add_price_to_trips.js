// Run migration: Add price column to trips table
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const db = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

async function runMigration() {
  try {
    console.log('🚀 Starting migration: Add price to trips table...\n');

    // Read SQL file
    const sqlPath = path.join(__dirname, '../migrations/006_add_price_to_trips.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    // Execute migration
    await db.query(sql);

    console.log('✅ Migration completed successfully!\n');
    console.log('Changes:');
    console.log('  - Added price column to trips table');
    console.log('  - Copied existing prices from routes table');
    console.log('  - Each trip now has its own individual price\n');

    // Show sample data
    const result = await db.query(`
      SELECT
        t.id,
        t.bus_number,
        t.price,
        r.origin,
        r.destination,
        r.base_price as route_price
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      ORDER BY t.id
      LIMIT 5
    `);

    console.log('Sample trips with individual prices:');
    console.table(result.rows);

    await db.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    await db.end();
    process.exit(1);
  }
}

runMigration();
