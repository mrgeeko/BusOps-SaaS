const pool = require('./db');

async function checkTrips() {
  try {
    const result = await pool.query(`
      SELECT t.id, t.route_id, t.departure_time, t.bus_number, t.operator_id,
             r.origin, r.destination
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      ORDER BY t.id
    `);

    console.log('\n🚌 Existing Trips:');
    console.log('==================');
    result.rows.forEach(trip => {
      console.log(`Trip #${trip.id}: ${trip.origin} → ${trip.destination} | Bus: ${trip.bus_number} | Operator: ${trip.operator_id}`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkTrips();
