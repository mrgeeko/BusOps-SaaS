const pool = require('./db');

async function checkTables() {
  try {
    // Check if buses table exists
    const busesCheck = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'buses'
      ORDER BY ordinal_position
    `);

    console.log('\n🚌 Buses table:');
    if (busesCheck.rows.length > 0) {
      console.log('✅ Table exists with columns:');
      busesCheck.rows.forEach(r => console.log(`   - ${r.column_name}: ${r.data_type}`));
    } else {
      console.log('❌ Table does not exist');
    }

    // Check if staff table exists
    const staffCheck = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'staff'
      ORDER BY ordinal_position
    `);

    console.log('\n👥 Staff table:');
    if (staffCheck.rows.length > 0) {
      console.log('✅ Table exists with columns:');
      staffCheck.rows.forEach(r => console.log(`   - ${r.column_name}: ${r.data_type}`));
    } else {
      console.log('❌ Table does not exist');
    }

    await pool.end();
  } catch (error) {
    console.error('Error:', error.message);
    await pool.end();
  }
}

checkTables();
