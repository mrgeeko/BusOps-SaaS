const { Pool } = require('pg');
const crypto = require('crypto');
require('dotenv').config();

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

function generateBookingReference() {
    const prefix = 'BUS';
    const randomPart1 = crypto.randomBytes(4).toString('hex').toUpperCase();
    const randomPart2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `${prefix}-${randomPart1}-${randomPart2}`;
}

async function fixDuplicates() {
    try {
        console.log('🔍 Checking for duplicate booking references...\n');

        // Find duplicates
        const duplicates = await pool.query(`
            SELECT booking_reference, COUNT(*) as count
            FROM bookings
            GROUP BY booking_reference
            HAVING COUNT(*) > 1
        `);

        if (duplicates.rows.length === 0) {
            console.log('✅ No duplicates found!');
            await pool.end();
            return;
        }

        console.log(`❌ Found ${duplicates.rows.length} duplicate booking references:`);
        duplicates.rows.forEach(row => {
            console.log(`   ${row.booking_reference}: ${row.count} occurrences`);
        });

        console.log('\n🔧 Fixing duplicates by generating new unique references...\n');

        // Fix each duplicate
        for (const dup of duplicates.rows) {
            const bookings = await pool.query(`
                SELECT id, booking_reference
                FROM bookings
                WHERE booking_reference = $1
                ORDER BY id
            `, [dup.booking_reference]);

            // Keep the first one, update the rest
            for (let i = 1; i < bookings.rows.length; i++) {
                const newRef = generateBookingReference();
                await pool.query(`
                    UPDATE bookings
                    SET booking_reference = $1
                    WHERE id = $2
                `, [newRef, bookings.rows[i].id]);

                console.log(`   ✅ Updated booking ID ${bookings.rows[i].id}: ${bookings.rows[i].booking_reference} → ${newRef}`);
            }
        }

        console.log('\n✅ All duplicates fixed!');

    } catch (error) {
        console.error('❌ Error:', error.message);
        throw error;
    } finally {
        await pool.end();
    }
}

fixDuplicates();
