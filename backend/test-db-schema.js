const pool = require('./db');

async function checkSchema() {
  try {
    // Get all tables
    const tablesResult = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);

    console.log('\n📊 Database Tables:');
    console.log('==================');
    tablesResult.rows.forEach(row => {
      console.log(`  ✓ ${row.table_name}`);
    });

    // Get table counts
    console.log('\n📈 Table Record Counts:');
    console.log('======================');
    for (const row of tablesResult.rows) {
      const countResult = await pool.query(`SELECT COUNT(*) FROM ${row.table_name}`);
      console.log(`  ${row.table_name}: ${countResult.rows[0].count} records`);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkSchema();
