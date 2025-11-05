// Fix booking_reference column length from VARCHAR(20) to VARCHAR(50)
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function fixBookingReferenceLength() {
  const client = await pool.connect();
  try {
    console.log('🔧 Fixing booking_reference column length...');

    // Alter the booking_reference column to allow 50 characters
    await client.query(`
      ALTER TABLE bookings
      ALTER COLUMN booking_reference TYPE VARCHAR(50);
    `);

    console.log('✅ Successfully updated booking_reference column to VARCHAR(50)');
    console.log('✅ The column can now store full UUID-based booking references');

  } catch (error) {
    console.error('❌ Error fixing booking_reference length:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run the fix
fixBookingReferenceLength()
  .then(() => {
    console.log('✅ Migration complete!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  });
