// Database Backup Script
// Run this before deploying migrations

const db = require('../db');
const fs = require('fs');
const path = require('path');

async function backupDatabase() {
  console.log('🔄 Starting database backup...\n');

  try {
    // Get all table data
    const tables = [
      'routes',
      'trips',
      'seats',
      'bookings',
      'users',
      'payments',
      'agents',
      'agent_commissions'
    ];

    const backupData = {
      timestamp: new Date().toISOString(),
      database: process.env.DB_NAME,
      tables: {}
    };

    for (const table of tables) {
      try {
        const result = await db.query(`SELECT * FROM ${table}`);
        backupData.tables[table] = {
          count: result.rows.length,
          data: result.rows
        };
        console.log(`✅ Backed up ${table}: ${result.rows.length} rows`);
      } catch (error) {
        console.log(`⚠️  Table ${table} not found or empty: ${error.message}`);
        backupData.tables[table] = {
          count: 0,
          data: [],
          error: error.message
        };
      }
    }

    // Create backups directory if it doesn't exist
    const backupsDir = path.join(__dirname, '../../backups');
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }

    // Save backup file
    const filename = `backup_${Date.now()}.json`;
    const filepath = path.join(backupsDir, filename);

    fs.writeFileSync(filepath, JSON.stringify(backupData, null, 2));

    console.log(`\n✅ Database backup completed successfully!`);
    console.log(`📁 Saved to: ${filepath}`);
    console.log(`📊 Total tables backed up: ${Object.keys(backupData.tables).length}`);

    const totalRows = Object.values(backupData.tables).reduce((sum, t) => sum + t.count, 0);
    console.log(`📈 Total rows: ${totalRows}\n`);

    process.exit(0);

  } catch (error) {
    console.error('❌ Backup failed:', error.message);
    process.exit(1);
  }
}

backupDatabase();
