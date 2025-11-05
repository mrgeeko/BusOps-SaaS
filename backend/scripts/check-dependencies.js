/**
 * Check Database Dependencies
 * Identifies objects that depend on user_type column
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

async function checkDependencies() {
    const client = await pool.connect();
    try {
        console.log('\n=== Checking Dependencies on user_type column ===\n');

        // Check views that use user_type
        const views = await client.query(`
            SELECT
                schemaname,
                viewname,
                definition
            FROM pg_views
            WHERE schemaname = 'public'
            AND definition ILIKE '%user_type%'
        `);

        if (views.rows.length > 0) {
            console.log('📋 Views using user_type:');
            views.rows.forEach(view => {
                console.log(`  - ${view.viewname}`);
            });
        } else {
            console.log('✓ No views depend on user_type');
        }

        // Check triggers
        const triggers = await client.query(`
            SELECT
                trigger_name,
                event_object_table,
                action_statement
            FROM information_schema.triggers
            WHERE trigger_schema = 'public'
            AND action_statement ILIKE '%user_type%'
        `);

        if (triggers.rows.length > 0) {
            console.log('\n⚡ Triggers using user_type:');
            triggers.rows.forEach(trigger => {
                console.log(`  - ${trigger.trigger_name} on ${trigger.event_object_table}`);
            });
        } else {
            console.log('\n✓ No triggers depend on user_type');
        }

        // Check functions
        const functions = await client.query(`
            SELECT
                routine_name,
                routine_definition
            FROM information_schema.routines
            WHERE routine_schema = 'public'
            AND routine_definition ILIKE '%user_type%'
        `);

        if (functions.rows.length > 0) {
            console.log('\n🔧 Functions using user_type:');
            functions.rows.forEach(func => {
                console.log(`  - ${func.routine_name}`);
            });
        } else {
            console.log('\n✓ No functions depend on user_type');
        }

        // Check current users table structure
        const columns = await client.query(`
            SELECT
                column_name,
                data_type,
                is_nullable,
                column_default
            FROM information_schema.columns
            WHERE table_name = 'users'
            AND column_name IN ('user_type', 'role', 'role_type')
            ORDER BY column_name
        `);

        console.log('\n📊 Current users table columns:');
        columns.rows.forEach(col => {
            console.log(`  - ${col.column_name}: ${col.data_type} ${col.is_nullable === 'NO' ? 'NOT NULL' : 'NULL'}`);
        });

    } finally {
        client.release();
        await pool.end();
    }
}

checkDependencies().catch(console.error);
