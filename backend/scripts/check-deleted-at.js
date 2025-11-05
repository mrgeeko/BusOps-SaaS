// Check which tables have deleted_at column
const db = require('../db');

async function checkDeletedAt() {
  try {
    const tables = ['operators', 'routes', 'trips', 'seats', 'bookings', 'payments', 'users'];

    console.log('🔍 Checking for deleted_at column in tables:\n');

    for (const table of tables) {
      const result = await db.query(`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = $1 AND column_name = 'deleted_at'
      `, [table]);

      const has = result.rows.length > 0;
      console.log(`  ${has ? '✅' : '❌'} ${table}`);
    }

    console.log('\n');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkDeletedAt();
