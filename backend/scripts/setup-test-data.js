// Setup test data for multi-tenancy testing
const db = require('../db');

async function setupTestData() {
  try {
    console.log('🔧 Setting up test data for multi-tenancy...\n');

    // Step 1: Activate all operators
    console.log('1️⃣ Activating operators...');
    await db.query(`
      UPDATE operators
      SET status = 'active'
      WHERE id IN (3, 7, 8)
    `);

    const operators = await db.query('SELECT id, company_name, status FROM operators ORDER BY id');
    console.log('✅ Operators updated:');
    operators.rows.forEach(op => {
      console.log(`   ${op.id}. ${op.company_name} - ${op.status}`);
    });

    // Step 2: Create routes for Greenline (operator_id 3)
    console.log('\n2️⃣ Creating routes for Greenline...');
    await db.query(`
      INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, operator_id, is_active)
      VALUES
        ('Dhaka', 'Comilla', 100, 2.5, 400.00, 3, true),
        ('Chittagong', 'Sylhet', 280, 6.0, 900.00, 3, true)
      ON CONFLICT DO NOTHING
    `);
    console.log('✅ Created 2 routes for Greenline');

    // Step 3: Create routes for Shyamoli (operator_id 7)
    console.log('\n3️⃣ Creating routes for Shyamoli...');
    await db.query(`
      INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, operator_id, is_active)
      VALUES
        ('Dhaka', 'Jessore', 170, 4.0, 600.00, 7, true)
      ON CONFLICT DO NOTHING
    `);
    console.log('✅ Created 1 route for Shyamoli');

    // Step 4: Verify route distribution
    console.log('\n4️⃣ Verifying route distribution...');
    const routeCounts = await db.query(`
      SELECT o.id, o.company_name, COUNT(r.id) as route_count
      FROM operators o
      LEFT JOIN routes r ON o.id = r.operator_id
      GROUP BY o.id, o.company_name
      ORDER BY o.id
    `);

    console.log('✅ Routes per operator:');
    routeCounts.rows.forEach(row => {
      console.log(`   ${row.company_name}: ${row.route_count} routes`);
    });

    console.log('\n✅ Test data setup complete!');
    console.log('\n📋 You can now test multi-tenancy isolation:');
    console.log('   - Demo (operator_id 1): 9 routes');
    console.log('   - Greenline (operator_id 3): 2 routes');
    console.log('   - Shyamoli (operator_id 7): 1 route');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error setting up test data:', error);
    process.exit(1);
  }
}

setupTestData();
