// Script to update price for a specific bus
require('dotenv').config();
const { Pool } = require('pg');

const db = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

async function updateBusPrice(busNumber, newPrice) {
  try {
    console.log(`🚀 Updating price for bus: ${busNumber}\n`);

    // Find the trip
    const findTrip = await db.query(`
      SELECT t.id, t.bus_number, t.price, r.origin, r.destination
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      WHERE t.bus_number = $1
    `, [busNumber]);

    if (findTrip.rows.length === 0) {
      console.log(`❌ Bus not found: ${busNumber}`);
      await db.end();
      process.exit(1);
    }

    const trip = findTrip.rows[0];
    console.log(`📍 Found trip:`);
    console.log(`   Trip ID: ${trip.id}`);
    console.log(`   Bus: ${trip.bus_number}`);
    console.log(`   Route: ${trip.origin} → ${trip.destination}`);
    console.log(`   Current Price: ${trip.price} BDT`);

    // Update the trip price
    const updateResult = await db.query(`
      UPDATE trips
      SET price = $1
      WHERE bus_number = $2
      RETURNING *
    `, [newPrice, busNumber]);

    console.log(`\n✅ Price updated successfully!`);
    console.log(`   New Price: ${newPrice} BDT`);
    console.log(`   Only this specific bus was updated.`);

    // Show all trips on same route to see the difference
    console.log(`\n📊 All trips on ${trip.origin} → ${trip.destination} route:`);
    const allTrips = await db.query(`
      SELECT t.bus_number, t.price
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      WHERE r.origin = $1 AND r.destination = $2
      ORDER BY t.bus_number
    `, [trip.origin, trip.destination]);

    console.table(allTrips.rows);

    await db.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating price:', error);
    await db.end();
    process.exit(1);
  }
}

// Get arguments from command line
const busNumber = process.argv[2] || 'Dhaka-Metro-Ga-11-9012';
const newPrice = parseFloat(process.argv[3]) || 650;

updateBusPrice(busNumber, newPrice);
