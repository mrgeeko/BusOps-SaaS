const pool = require('./db');

async function checkAvailableSeats() {
  try {
    const result = await pool.query(`
      SELECT
        s.id,
        s.seat_number,
        s.is_available,
        EXISTS(SELECT 1 FROM booking_seats bs WHERE bs.seat_id = s.id) as is_booked
      FROM seats s
      WHERE s.trip_id = 2
      AND s.is_available = true
      ORDER BY s.seat_number
      LIMIT 10
    `);

    console.log('\n💺 Available Seats for Trip 2:');
    console.log('===============================');
    result.rows.forEach(seat => {
      console.log(`  Seat ${seat.seat_number} (ID: ${seat.id}) - Available: ${seat.is_available}, Booked: ${seat.is_booked}`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkAvailableSeats();
