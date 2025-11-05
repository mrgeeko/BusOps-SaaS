const pool = require('./db');

async function dropTrigger() {
  try {
    // Drop the seat generation trigger
    await pool.query(`
      DROP TRIGGER IF EXISTS trigger_generate_seats_on_trip_insert ON trips
    `);

    console.log('✅ Trigger trigger_generate_seats_on_trip_insert dropped successfully');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

dropTrigger();
