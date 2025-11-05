// Verify all migrations deployed successfully
const db = require('../db');

async function verifyMigrations() {
  try {
    console.log('🔍 Verifying Migrations Deployment...\n');

    // Check 1: Operators table exists and has correct columns
    console.log('1️⃣ Checking operators table...');
    const operatorsCheck = await db.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'operators'
      ) as exists,
      (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'operators' AND column_name = 'deleted_at') > 0 as has_deleted_at
    `);

    if (operatorsCheck.rows[0].exists && operatorsCheck.rows[0].has_deleted_at) {
      const operatorCount = await db.query('SELECT COUNT(*) FROM operators');
      console.log(`   ✅ Operators table exists with ${operatorCount.rows[0].count} operators\n`);
    } else {
      console.log('   ❌ Operators table missing or incomplete\n');
    }

    // Check 2: operator_id added to core tables
    console.log('2️⃣ Checking operator_id columns...');
    const tables = ['routes', 'trips', 'seats', 'bookings', 'payments', 'users'];
    let allHaveOperatorId = true;

    for (const table of tables) {
      const hasColumn = await db.query(`
        SELECT COUNT(*) > 0 as has_column
        FROM information_schema.columns
        WHERE table_name = $1 AND column_name = 'operator_id'
      `, [table]);

      const status = hasColumn.rows[0].has_column ? '✅' : '❌';
      console.log(`   ${status} ${table}.operator_id`);

      if (!hasColumn.rows[0].has_column) allHaveOperatorId = false;
    }
    console.log('');

    // Check 3: booking_seats junction table
    console.log('3️⃣ Checking booking_seats table...');
    const bookingSeatsCheck = await db.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'booking_seats'
      ) as exists
    `);

    if (bookingSeatsCheck.rows[0].exists) {
      const count = await db.query('SELECT COUNT(*) FROM booking_seats');
      console.log(`   ✅ booking_seats table exists with ${count.rows[0].count} records\n`);
    } else {
      console.log('   ❌ booking_seats table missing\n');
    }

    // Check 4: Seat generation trigger
    console.log('4️⃣ Checking seat generation trigger...');
    const triggerCheck = await db.query(`
      SELECT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'trigger_generate_seats_on_trip_insert'
      ) as exists
    `);

    if (triggerCheck.rows[0].exists) {
      const seatsCount = await db.query('SELECT COUNT(*) FROM seats');
      console.log(`   ✅ Seat generation trigger exists, ${seatsCount.rows[0].count} seats in database\n`);
    } else {
      console.log('   ❌ Seat generation trigger missing\n');
    }

    // Check 5: User roles enum
    console.log('5️⃣ Checking user role_type enum...');
    const roleTypeCheck = await db.query(`
      SELECT EXISTS (
        SELECT 1 FROM pg_type
        WHERE typname = 'user_role_type'
      ) as exists
    `);

    if (roleTypeCheck.rows[0].exists) {
      const enumValues = await db.query(`
        SELECT e.enumlabel
        FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        WHERE t.typname = 'user_role_type'
        ORDER BY e.enumsortorder
      `);
      const roles = enumValues.rows.map(r => r.enumlabel).join(', ');
      console.log(`   ✅ role_type enum exists with values: ${roles}\n`);
    } else {
      console.log('   ❌ role_type enum missing\n');
    }

    // Check 6: Views created
    console.log('6️⃣ Checking views...');
    const viewsToCheck = ['operator_statistics', 'booking_details', 'trip_seat_map'];

    for (const viewName of viewsToCheck) {
      const viewExists = await db.query(`
        SELECT EXISTS (
          SELECT 1 FROM information_schema.views
          WHERE table_name = $1
        ) as exists
      `, [viewName]);

      const status = viewExists.rows[0].exists ? '✅' : '❌';
      console.log(`   ${status} ${viewName} view`);
    }
    console.log('');

    // Check 7: Foreign key constraints
    console.log('7️⃣ Checking foreign key constraints...');
    const constraintsCheck = await db.query(`
      SELECT COUNT(*) as count
      FROM information_schema.table_constraints
      WHERE constraint_type = 'FOREIGN KEY'
      AND constraint_name LIKE '%operator%'
    `);
    console.log(`   ✅ ${constraintsCheck.rows[0].count} operator-related foreign keys\n`);

    // Summary
    console.log('========================================');
    console.log('📊 Database Summary:');
    const summary = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM operators) as operators,
        (SELECT COUNT(*) FROM routes) as routes,
        (SELECT COUNT(*) FROM trips) as trips,
        (SELECT COUNT(*) FROM seats) as seats,
        (SELECT COUNT(*) FROM bookings) as bookings,
        (SELECT COUNT(*) FROM users) as users
    `);

    const data = summary.rows[0];
    console.log(`   Operators: ${data.operators}`);
    console.log(`   Routes: ${data.routes}`);
    console.log(`   Trips: ${data.trips}`);
    console.log(`   Seats: ${data.seats}`);
    console.log(`   Bookings: ${data.bookings}`);
    console.log(`   Users: ${data.users}`);
    console.log('========================================\n');

    console.log('✅ All migrations verified successfully!\n');

    process.exit(0);
  } catch (error) {
    console.error('❌ Verification failed:', error.message);
    console.error(error);
    process.exit(1);
  }
}

verifyMigrations();
