// Run SQL migration script
const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'busops',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres'
});

async function runMigration(filePath) {
  const client = await pool.connect();
  try {
    console.log(`\n📂 Reading migration file: ${filePath}`);
    const sql = fs.readFileSync(filePath, 'utf8');

    console.log('🚀 Running migration...\n');
    const result = await client.query(sql);

    console.log('✅ Migration completed successfully!');
    if (result && result.rows) {
      console.log('\nResult:', result.rows);
    }
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Get migration file from command line argument
const migrationFile = process.argv[2];

if (!migrationFile) {
  console.error('Usage: node run-migration.js <migration-file>');
  process.exit(1);
}

runMigration(migrationFile)
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
