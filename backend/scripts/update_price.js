// Script to update price for bus Dhaka-Metro-Ga-11-9012
require('dotenv').config();
const { Pool } = require('pg');

const db = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

async function updatePrice() {
  try {
    console.log('Connecting to database...');

    // Find the trip
    const findTrip = await db.query(`
      SELECT t.id, t.bus_number, t.route_id, r.base_price, r.origin, r.destination
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      WHERE t.bus_number = 'Dhaka-Metro-Ga-11-9012'
    `);

    if (findTrip.rows.length === 0) {
      console.log('❌ Bus not found: Dhaka-Metro-Ga-11-9012');
      process.exit(1);
    }

    const trip = findTrip.rows[0];
    console.log(`\n📍 Found trip:`);
    console.log(`   Trip ID: ${trip.id}`);
    console.log(`   Bus: ${trip.bus_number}`);
    console.log(`   Route: ${trip.origin} → ${trip.destination}`);
    console.log(`   Route ID: ${trip.route_id}`);
    console.log(`   Current Price: ${trip.base_price} BDT`);

    // Update the route price
    const updateResult = await db.query(`
      UPDATE routes
      SET base_price = 650
      WHERE id = $1
      RETURNING *
    `, [trip.route_id]);

    console.log(`\n✅ Price updated successfully!`);
    console.log(`   New Price: 650 BDT`);
    console.log(`   This affects all trips on route: ${trip.origin} → ${trip.destination}`);

    await db.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error updating price:', error);
    await db.end();
    process.exit(1);
  }
}

updatePrice();
