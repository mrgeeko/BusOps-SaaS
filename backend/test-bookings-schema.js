const pool = require('./db');

async function checkBookingsSchema() {
  try {
    const result = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'bookings'
      ORDER BY ordinal_position
    `);

    console.log('\n📋 Bookings Table Columns:');
    console.log('==========================');
    result.rows.forEach(col => {
      console.log(`  ${col.column_name} (${col.data_type})`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkBookingsSchema();
