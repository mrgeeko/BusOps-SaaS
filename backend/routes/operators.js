const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');

// Operator Signup
router.post('/signup', async (req, res) => {
    const { company_name, bus_count, city, full_name, email, phone, password, plan } = req.body;

    try {
        // Validate required fields
        if (!company_name || !bus_count || !city || !full_name || !email || !phone || !password) {
            return res.json({
                success: false,
                message: 'All fields are required'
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

        // Check if email already exists
        const emailCheck = await pool.query(
            'SELECT id FROM users WHERE email = $1',
            [email]
        );

        if (emailCheck.rows.length > 0) {
            return res.json({
                success: false,
                message: 'Email already registered'
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create operator and user in transaction
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Create operator
            const operatorResult = await client.query(
                `INSERT INTO operators (
                    company_name, total_buses, city, subscription_status, plan_type
                ) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
                [company_name, bus_count, city, 'trial', plan || 'professional']
            );

            const operatorId = operatorResult.rows[0].id;

            // Create admin user for operator
            const userResult = await client.query(
                `INSERT INTO users (
                    full_name, email, password_hash, phone, role, user_type, operator_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
                [full_name, email, hashedPassword, phone, 'admin', 'operator_admin', operatorId]
            );

            await client.query('COMMIT');

            res.json({
                success: true,
                message: 'Account created successfully. You can now login.',
                data: {
                    user_id: userResult.rows[0].id,
                    operator_id: operatorId,
                    plan: plan || 'professional'
                }
            });

        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('Signup error:', error);
        res.status(500).json({
            success: false,
            message: 'Server error during signup'
        });
    }
});

module.exports = router;
