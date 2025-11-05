// Check constraints on operators table
const db = require('../db');

async function checkConstraints() {
  try {
    const result = await db.query(`
      SELECT
        con.conname AS constraint_name,
        pg_get_constraintdef(con.oid) AS constraint_definition
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      WHERE rel.relname = 'operators'
      ORDER BY con.conname;
    `);

    console.log('🔍 Constraints on operators table:\n');
    result.rows.forEach(row => {
      console.log(`${row.constraint_name}:`);
      console.log(`  ${row.constraint_definition}\n`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkConstraints();
