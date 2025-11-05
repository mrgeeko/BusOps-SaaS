// BusOps Database Connection
// This file creates a connection pool to PostgreSQL

// Import the PostgreSQL library
const { Pool } = require('pg');

// Import dotenv to read .env file
require('dotenv').config();

// Create a connection pool
// Think of a pool like a parking lot for database connections
// Instead of opening/closing connections constantly (slow),
// we keep a few ready to use (fast!)
const pool = new Pool({
  host: process.env.DB_HOST,       // Where is the database? (localhost)
  port: process.env.DB_PORT,       // Which port? (5432)
  user: process.env.DB_USER,       // Username (postgres)
  password: process.env.DB_PASSWORD, // Password (Rafi6961.)
  database: process.env.DB_NAME,   // Which database? (busops_db)
});

// Test the connection when this file is loaded
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Error connecting to database:', err.message);
  } else {
    console.log('✅ Successfully connected to PostgreSQL database!');
    release(); // Release the connection back to the pool
  }
});

// Export the pool so other files can use it
module.exports = pool;
