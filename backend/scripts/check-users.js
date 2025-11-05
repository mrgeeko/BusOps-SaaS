// Check users table structure
const db = require('../db');

async function checkUsers() {
  try {
    const result = await db.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'users'
      ORDER BY ordinal_position
    `);

    console.log('📋 Users table columns:\n');
    result.rows.forEach((col, idx) => {
      console.log(`  ${idx + 1}. ${col.column_name} (${col.data_type})`);
    });

    console.log('\n');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkUsers();
