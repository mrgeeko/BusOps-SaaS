// Migration: Create users table for authentication
// Run this to add user authentication to the system

const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigration() {
  try {
    console.log('🚀 Creating users table for authentication...\n');

    // Read the SQL migration file
    const migrationPath = path.join(__dirname, '../migrations/004_create_users_table.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log('📄 Running migration: 004_create_users_table.sql');

    // Execute the SQL
    await db.query(sql);

    console.log('\n✅ Migration completed successfully!');
    console.log('👤 Users table created with columns:');
    console.log('   - id (primary key)');
    console.log('   - email (unique)');
    console.log('   - password_hash (bcrypt encrypted)');
    console.log('   - full_name');
    console.log('   - phone');
    console.log('   - role (customer/admin/operator)');
    console.log('   - is_active (account status)');
    console.log('   - is_verified (email verification status)');
    console.log('   - created_at, updated_at, last_login\n');

    // Verify table was created
    const result = await db.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'users'
      ORDER BY ordinal_position;
    `);

    console.log('📋 Table structure verified:');
    result.rows.forEach(col => {
      console.log(`   - ${col.column_name} (${col.data_type})`);
    });

    console.log('\n🎉 Users table ready for authentication system!');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    console.error('\nFull error:', error);
    process.exit(1);
  }
}

// Run the migration
runMigration();
