// Create admin user with properly hashed password
require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const db = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

async function createAdminUser() {
  try {
    console.log('🚀 Creating admin user...\n');

    // Hash the admin password
    const adminPassword = 'admin123';
    const passwordHash = await bcrypt.hash(adminPassword, 10);

    // Check if admin user already exists
    const checkAdmin = await db.query(
      'SELECT id, email, role FROM users WHERE email = $1',
      ['admin@busops.com']
    );

    if (checkAdmin.rows.length > 0) {
      console.log('⚠️  Admin user already exists. Updating role and password...\n');

      // Update existing user to admin
      await db.query(
        'UPDATE users SET role = $1, password_hash = $2 WHERE email = $3',
        ['admin', passwordHash, 'admin@busops.com']
      );

      console.log('✅ Admin user updated successfully!\n');
    } else {
      // Create new admin user
      await db.query(`
        INSERT INTO users (full_name, email, phone, password_hash, role)
        VALUES ($1, $2, $3, $4, $5)
      `, [
        'Admin User',
        'admin@busops.com',
        '+880-1700-000000',
        passwordHash,
        'admin'
      ]);

      console.log('✅ Admin user created successfully!\n');
    }

    console.log('📋 Admin Credentials:');
    console.log('   Email: admin@busops.com');
    console.log('   Password: admin123');
    console.log('   Role: admin\n');

    console.log('⚠️  IMPORTANT: Change this password after first login!\n');

    // Show all users with their roles
    const allUsers = await db.query('SELECT id, full_name, email, role FROM users ORDER BY role DESC, id');
    console.log('📊 All users in the system:');
    console.table(allUsers.rows);

    await db.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error creating admin user:', error);
    await db.end();
    process.exit(1);
  }
}

createAdminUser();
