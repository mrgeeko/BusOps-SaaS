const pool = require('./db');

async function checkTriggers() {
  try {
    const result = await pool.query(`
      SELECT
        trigger_name,
        event_object_table,
        action_statement,
        action_timing
      FROM information_schema.triggers
      WHERE event_object_table = 'trips'
    `);

    console.log('\n🔧 Triggers on trips table:');
    console.log('============================');
    if (result.rows.length === 0) {
      console.log('  No triggers found');
    } else {
      result.rows.forEach(trigger => {
        console.log(`\n  Trigger: ${trigger.trigger_name}`);
        console.log(`  Timing: ${trigger.action_timing}`);
        console.log(`  Action: ${trigger.action_statement}`);
      });
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkTriggers();
