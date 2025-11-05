/**
 * Check Existing Functions
 */

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

async function checkFunctions() {
    const client = await pool.connect();
    try {
        console.log('\n=== Existing calculate_agent_commission Functions ===\n');

        const functions = await client.query(`
            SELECT
                p.proname as function_name,
                pg_get_function_arguments(p.oid) as arguments,
                pg_get_function_result(p.oid) as return_type,
                pg_get_functiondef(p.oid) as definition
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname = 'calculate_agent_commission'
        `);

        if (functions.rows.length > 0) {
            functions.rows.forEach((func, index) => {
                console.log(`Function ${index + 1}:`);
                console.log(`  Name: ${func.function_name}`);
                console.log(`  Arguments: ${func.arguments}`);
                console.log(`  Return Type: ${func.return_type}`);
                console.log(`\nDefinition:\n${func.definition}\n`);
                console.log('---\n');
            });
        } else {
            console.log('No calculate_agent_commission functions found');
        }

    } finally {
        client.release();
        await pool.end();
    }
}

checkFunctions().catch(console.error);
