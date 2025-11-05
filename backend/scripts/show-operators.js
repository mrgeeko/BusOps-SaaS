// Show current operators data
const db = require('../db');

async function showOperators() {
  try {
    const result = await db.query('SELECT id, company_name, subdomain, subscription_status FROM operators ORDER BY id');

    console.log('📊 Current Operators in Database:\n');
    result.rows.forEach(op => {
      console.log(`  ID ${op.id}: ${op.company_name}`);
      console.log(`    Subdomain: ${op.subdomain}`);
      console.log(`    Status: ${op.subscription_status}`);
      console.log('');
    });

    console.log(`Total: ${result.rows.length} operators\n`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

showOperators();
