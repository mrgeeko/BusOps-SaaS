const pool = require('./db');

async function checkSeatsSchema() {
  try {
    const result = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'seats'
      ORDER BY ordinal_position
    `);

    console.log('\n💺 Seats Table Columns:');
    console.log('=======================');
    result.rows.forEach(col => {
      console.log(`  ${col.column_name} (${col.data_type})`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkSeatsSchema();
