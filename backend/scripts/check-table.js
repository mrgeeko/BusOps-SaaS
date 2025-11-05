// Check if operators table exists and show its structure
const db = require('../db');

async function checkTable() {
  try {
    // Check if table exists
    const tableExists = await db.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'operators'
      );
    `);

    console.log('🔍 Checking operators table...\n');
    console.log('Table exists:', tableExists.rows[0].exists);

    if (tableExists.rows[0].exists) {
      // Show table structure
      const columns = await db.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_name = 'operators'
        ORDER BY ordinal_position;
      `);

      console.log('\n📋 Table structure:');
      console.log('Columns:', columns.rows.length);
      columns.rows.forEach((col, idx) => {
        console.log(`  ${idx + 1}. ${col.column_name} (${col.data_type})`);
      });

      // Check for deleted_at specifically
      const hasDeletedAt = columns.rows.some(col => col.column_name === 'deleted_at');
      console.log('\n❓ Has deleted_at column:', hasDeletedAt);

      // Count rows
      const count = await db.query('SELECT COUNT(*) FROM operators');
      console.log('📊 Row count:', count.rows[0].count);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkTable();
