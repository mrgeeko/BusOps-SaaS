// Database Migration Runner
// This script runs SQL migration files to set up your database

const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigration() {
  try {
    console.log('🚀 Starting database migration...\n');

    // Read the SQL migration file
    const migrationPath = path.join(__dirname, '../migrations/001_create_tables.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log('📄 Running migration: 001_create_tables.sql');

    // Execute the SQL
    await db.query(sql);

    console.log('\n✅ Migration completed successfully!');
    console.log('📊 Your database tables are ready!\n');

    // Verify tables were created
    const result = await db.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);

    console.log('📋 Tables in database:');
    result.rows.forEach(row => {
      console.log(`   - ${row.table_name}`);
    });

    console.log('\n🎉 Database setup complete!');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\nFull error:', error);
    process.exit(1);
  }
}

// Run the migration
runMigration();
