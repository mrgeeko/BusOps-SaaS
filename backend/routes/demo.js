const express = require('express');
const router = express.Router();
const pool = require('../db');

// Schedule a Demo
router.post('/schedule', async (req, res) => {
    const { company_name, full_name, email, phone, bus_count, preferred_date, preferred_time, message } = req.body;

    try {
        // Validate required fields
        if (!company_name || !full_name || !email || !phone || !bus_count || !preferred_date || !preferred_time) {
            return res.json({
                success: false,
                message: 'All required fields must be filled'
            });
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.json({
                success: false,
                message: 'Invalid email format'
            });
        }

        // Validate phone format
        const phoneRegex = /^(\+880|880)?[0-9]{10,11}$/;
        if (!phoneRegex.test(phone.replace(/\s+/g, ''))) {
            return res.json({
                success: false,
                message: 'Invalid phone number format'
            });
        }

        // Create demo_requests table if it doesn't exist
        await pool.query(`
            CREATE TABLE IF NOT EXISTS demo_requests (
                id SERIAL PRIMARY KEY,
                company_name VARCHAR(255) NOT NULL,
                full_name VARCHAR(255) NOT NULL,
                email VARCHAR(255) NOT NULL,
                phone VARCHAR(20) NOT NULL,
                bus_count INTEGER NOT NULL,
                preferred_date DATE NOT NULL,
                preferred_time VARCHAR(50) NOT NULL,
                message TEXT,
                status VARCHAR(50) DEFAULT 'pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Insert demo request
        const result = await pool.query(
            `INSERT INTO demo_requests (
                company_name, full_name, email, phone, bus_count, preferred_date, preferred_time, message
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
            [company_name, full_name, email, phone, bus_count, preferred_date, preferred_time, message || '']
        );

        res.json({
            success: true,
            message: 'Demo request submitted successfully. We will contact you shortly.',
            data: {
                request_id: result.rows[0].id
            }
        });

    } catch (error) {
        console.error('Demo scheduling error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while scheduling demo'
        });
    }
});

// Get all demo requests (Admin only - we'll add auth later)
router.get('/requests', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT * FROM demo_requests ORDER BY created_at DESC`
        );

        res.json({
            success: true,
            data: result.rows
        });

    } catch (error) {
        console.error('Error fetching demo requests:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while fetching demo requests'
        });
    }
});

module.exports = router;
