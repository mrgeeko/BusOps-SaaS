const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

async function getAdminDetails() {
  try {
    console.log('🔍 Fetching Admin User Details...\n');

    const result = await pool.query(`
      SELECT
        id,
        email,
        full_name,
        phone,
        role,
        user_type,
        operator_id,
        created_at
      FROM users
      WHERE role = $1 OR user_type = $2
      ORDER BY created_at ASC
    `, ['admin', 'super_admin']);

    if (result.rows.length === 0) {
      console.log('❌ No admin users found in the database.');
      console.log('\n💡 Tip: Register an admin user via the admin registration endpoint.');
    } else {
      console.log('👤 Admin Users Found:\n');
      console.log('='.repeat(60));

      result.rows.forEach((user, index) => {
        console.log(`\nAdmin #${index + 1}:`);
        console.log('  ID:', user.id);
        console.log('  Email:', user.email);
        console.log('  Name:', user.full_name);
        console.log('  Phone:', user.phone || 'Not set');
        console.log('  Role:', user.role);
        console.log('  User Type:', user.user_type || 'Not set');
        console.log('  Operator ID:', user.operator_id || 'None (Super Admin)');
        console.log('  Created:', user.created_at);
      });

      console.log('\n' + '='.repeat(60));
      console.log('\n📝 Login Credentials:');
      console.log('  Email:', result.rows[0].email);
      console.log('  Password: (the password you set during registration)');
      console.log('\n🔐 Note: Passwords are hashed and cannot be retrieved.');
      console.log('   If you forgot the password, you need to reset it.');
    }

  } catch (error) {
    console.error('❌ Error fetching admin details:', error.message);
  } finally {
    await pool.end();
  }
}

getAdminDetails();
