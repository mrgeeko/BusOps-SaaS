// Migration: Add user_id to bookings table
// Run this to link bookings with user accounts

const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigration() {
  try {
    console.log('🚀 Adding user_id to bookings table...\n');

    // Read the SQL migration file
    const migrationPath = path.join(__dirname, '../migrations/005_add_user_to_bookings.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log('📄 Running migration: 005_add_user_to_bookings.sql');

    // Execute the SQL
    await db.query(sql);

    console.log('\n✅ Migration completed successfully!');
    console.log('🔗 Changes made:');
    console.log('   - Added user_id column to bookings table');
    console.log('   - Added foreign key constraint to users table');
    console.log('   - Added indexes for faster queries');
    console.log('\n📊 Bookings are now linked to user accounts!\n');

    console.log('🎉 Ready to track user bookings!');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\nFull error:', error);
    process.exit(1);
  }
}

// Run the migration
runMigration();
