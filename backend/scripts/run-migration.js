// Migration Runner Script
// Run a specific migration file using Node.js

const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigration(migrationFile) {
  console.log(`🔄 Running migration: ${migrationFile}\n`);

  try {
    // Read the migration file
    const migrationPath = path.join(__dirname, '../migrations', migrationFile);

    if (!fs.existsSync(migrationPath)) {
      throw new Error(`Migration file not found: ${migrationPath}`);
    }

    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log(`📄 Loaded SQL from: ${migrationPath}`);
    console.log(`📏 SQL length: ${sql.length} characters\n`);

    // Execute the migration
    console.log('⚙️  Executing migration...\n');

    // For multi-statement migrations, we need to execute as a single transaction
    // PostgreSQL handles BEGIN/COMMIT blocks properly this way
    const client = await db.connect();
    try {
      await client.query(sql);
      console.log(`✅ Migration ${migrationFile} completed successfully!\n`);
    } finally {
      client.release();
    }
    process.exit(0);

  } catch (error) {
    console.error(`❌ Migration failed: ${error.message}`);
    console.error(`\nError details:`, error);
    process.exit(1);
  }
}

// Get migration file from command line argument
const migrationFile = process.argv[2];

if (!migrationFile) {
  console.error('❌ Usage: node run-migration.js <migration-file>');
  console.error('Example: node run-migration.js 009_create_operators_table.sql');
  process.exit(1);
}

runMigration(migrationFile);
