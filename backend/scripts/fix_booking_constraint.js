// Migration: Fix booking_reference constraint
// Removes UNIQUE constraint to allow multiple seats per booking

const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigration() {
  try {
    console.log('🚀 Starting constraint fix migration...\n');

    // Read the SQL migration file
    const migrationPath = path.join(__dirname, '../migrations/003_fix_booking_reference_constraint.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log('📄 Running migration: 003_fix_booking_reference_constraint.sql');

    // Execute the SQL
    await db.query(sql);

    console.log('\n✅ Migration completed successfully!');
    console.log('🔓 booking_reference UNIQUE constraint has been removed');
    console.log('📝 Multiple seats can now share the same booking reference\n');

    console.log('🎉 Database constraint fix complete!');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\nFull error:', error);
    process.exit(1);
  }
}

// Run the migration
runMigration();
