// Database Seed Runner
// Populates your database with sample data for testing

const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runSeed() {
  try {
    console.log('🌱 Starting database seeding...\n');

    // Read the SQL seed file
    const seedPath = path.join(__dirname, '../migrations/002_seed_data.sql');
    const sql = fs.readFileSync(seedPath, 'utf8');

    console.log('📄 Running seed: 002_seed_data.sql');

    // Execute the SQL
    await db.query(sql);

    console.log('\n✅ Seed completed successfully!');
    console.log('📊 Your database now has sample data!\n');

    console.log('🎉 You can now:');
    console.log('  - View data in pgAdmin');
    console.log('  - Build APIs to query this data');
    console.log('  - Test booking flows with real routes\n');

    process.exit(0);

  } catch (error) {
    console.error('\n❌ Seed failed:', error.message);
    console.error('\nFull error:', error);
    process.exit(1);
  }
}

// Run the seed
runSeed();
