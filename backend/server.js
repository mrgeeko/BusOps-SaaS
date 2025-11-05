// BusOps Backend Server
// This is your main server file - the heart of your backend!

// Import required packages
const express = require('express');      // Web framework for building APIs
const cors = require('cors');            // Allows frontend to connect to backend
const dotenv = require('dotenv');        // Reads .env file for configuration
const bcrypt = require('bcrypt');        // Password hashing
const jwt = require('jsonwebtoken');     // JWT token generation/verification
const { v4: uuidv4 } = require('uuid');  // Generate unique IDs
const SSLCommerzPayment = require('sslcommerz-lts'); // SSL Commerz payment gateway
const helmet = require('helmet');        // Security headers
const rateLimit = require('express-rate-limit'); // Rate limiting
const compression = require('compression'); // Response compression
const winston = require('winston');      // Logging
const PDFDocument = require('pdfkit');   // PDF generation
const { Parser } = require('json2csv'); // CSV generation
const db = require('./db');              // Our database connection
const tenantMiddleware = require('./middleware/tenant'); // Multi-tenancy middleware
const smsService = require('./services/sms.service'); // SMS notification service

// Load environment variables from .env file
dotenv.config();

// ========================================
// LOGGER CONFIGURATION
// ========================================
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' })
  ]
});

// If not in production, also log to console
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }));
}

// Create an Express app (your server)
const app = express();

// Get port from environment variable, or use 5000 as default
const PORT = process.env.PORT || 5000;

// ========================================
// MIDDLEWARE
// ========================================
// Middleware = functions that run BEFORE your route handlers
// Think of them like security checkpoints or preprocessing steps

// 1. Security Headers - Helmet protects from common vulnerabilities
app.use(helmet({
  contentSecurityPolicy: false, // Disable for now to allow inline scripts
  crossOriginEmbedderPolicy: false
}));

// 2. Response Compression - Reduces bandwidth usage
app.use(compression());

// 3. CORS - Allows requests from your frontend
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:5000', 'http://localhost:3000'];

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or Postman)
    if (!origin) return callback(null, true);

    if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// 4. Rate Limiting - Prevent API abuse
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.RATE_LIMIT_MAX || 100, // limit each IP to 100 requests per windowMs
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});

// Apply rate limiting to all API routes
app.use('/api/', apiLimiter);

// Stricter rate limiting for authentication endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 login attempts per windowMs
  message: {
    success: false,
    message: 'Too many login attempts, please try again after 15 minutes.'
  }
});

// 5. JSON Parser - Converts incoming JSON data into JavaScript objects
app.use(express.json({ limit: '10mb' })); // Limit payload size

// 6. URL Encoded Parser
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 7. Request Logging
app.use((req, res, next) => {
  const startTime = Date.now();

  // Log after response is sent
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const logData = {
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.get('user-agent')
    };

    if (res.statusCode >= 400) {
      logger.error('Request failed', logData);
    } else {
      logger.info('Request completed', logData);
    }
  });

  // Also log to console in development
  if (process.env.NODE_ENV !== 'production') {
    console.log(`${req.method} ${req.url}`);
  }

  next();
});

// 8. Serve static files from frontend folder
const path = require('path');
app.use(express.static(path.join(__dirname, '../frontend')));

// 9. Tenant detection - auto-detect operator from subdomain/header
app.use(tenantMiddleware.detectOperator);

// ========================================
// ROUTES (API ENDPOINTS)
// ========================================

// Route 1: Health check - Test if server is running
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to BusOps API! 🚌',
    status: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

// Route 2: Health check endpoint - For production monitoring
app.get('/health', async (req, res) => {
  try {
    // Check database connection
    const dbStart = Date.now();
    await db.query('SELECT 1');
    const dbDuration = Date.now() - dbStart;

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      database: {
        status: 'connected',
        responseTime: `${dbDuration}ms`
      },
      environment: process.env.NODE_ENV || 'development'
    });
  } catch (error) {
    logger.error('Health check failed', { error: error.message });
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      database: {
        status: 'disconnected',
        error: error.message
      }
    });
  }
});

// Route 3: Database test - Verify database connection
app.get('/api/test-db', async (req, res) => {
  try {
    // Try to run a simple query
    const result = await db.query('SELECT NOW() as current_time');

    res.json({
      message: 'Database connection successful! ✅',
      currentTime: result.rows[0].current_time
    });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({
      message: 'Database connection failed ❌',
      error: error.message
    });
  }
});

// Route 3: Your first custom endpoint!
app.get('/api/hello', (req, res) => {
  res.json({
    message: 'Hello from BusOps! 👋',
    tip: 'You just created your first API endpoint!',
    nextStep: 'Start building routes, trips, and bookings!'
  });
});

// ========================================
// AUTHENTICATION - Day 4 Feature!
// ========================================

// REGISTER - Create new user account
app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const { email, password, full_name, phone } = req.body;

    // Validate required fields
    if (!email || !password || !full_name) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
        required: ['email', 'password', 'full_name']
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format'
      });
    }

    // Validate password strength (minimum 6 characters)
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }

    // Check if email already exists
    const existingUser = await db.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    // Hash password (10 salt rounds for good security)
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user (operator_id will be NULL for customer registrations)
    const result = await db.query(`
      INSERT INTO users (email, password_hash, full_name, phone, role_type, is_active, is_verified)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, email, full_name, phone, role_type, is_active, is_verified, operator_id, created_at
    `, [email.toLowerCase(), passwordHash, full_name, phone || null, 'passenger', true, false]);

    const user = result.rows[0];

    // Generate JWT token (including operator_id and role_type for multi-tenancy)
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role_type: user.role_type,              // Using new role_type enum
        operator_id: user.operator_id || null   // Null for super admins, ID for operator users
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        phone: user.phone,
        role_type: user.role_type
      },
      token
    });

  } catch (error) {
    console.error('Error registering user:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register user',
      error: error.message
    });
  }
});

// LOGIN - Authenticate user
app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
        required: ['email', 'password']
      });
    }

    // Find user by email (including operator_id and role_type for multi-tenancy)
    const result = await db.query(`
      SELECT id, email, password_hash, full_name, phone, role_type, is_active, is_verified,
             operator_id
      FROM users
      WHERE email = $1
    `, [email.toLowerCase()]);

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const user = result.rows[0];

    // Check if account is active
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Account is disabled. Please contact support.'
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Update last login timestamp
    await db.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);

    // Generate JWT token (including operator_id and role_type for multi-tenancy)
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role_type: user.role_type,              // Using new role_type enum
        operator_id: user.operator_id || null   // Null for super admins, ID for operator users
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      success: true,
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        phone: user.phone,
        role_type: user.role_type,
        is_verified: user.is_verified
      },
      token
    });

  } catch (error) {
    console.error('Error logging in:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to login',
      error: error.message
    });
  }
});

// MIDDLEWARE: Verify JWT Token (use this to protect routes)
const authenticateToken = (req, res, next) => {
  // Get token from Authorization header
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Format: "Bearer TOKEN"

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. No token provided.'
    });
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // Add user info to request object
    next(); // Continue to the actual route handler
  } catch (error) {
    return res.status(403).json({
      success: false,
      message: 'Invalid or expired token'
    });
  }
};

// MIDDLEWARE: Verify Admin Role - Updated for role_type enum
const authenticateAdmin = (req, res, next) => {
  // This middleware must be used AFTER authenticateToken
  // req.user should already be set by authenticateToken

  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  // Check for operator_admin or super_admin roles
  // Support multiple field names: role_type, user_type, role
  const userRole = req.user.role_type || req.user.user_type || req.user.role;

  if (userRole !== 'operator_admin' && userRole !== 'super_admin' && userRole !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Admin privileges required.',
      your_role: userRole
    });
  }

  next(); // User is admin, proceed to route handler
};

// GET CURRENT USER - Protected route example
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    // req.user comes from authenticateToken middleware
    const result = await db.query(`
      SELECT id, email, full_name, phone, role_type, is_active, is_verified, created_at, last_login
      FROM users
      WHERE id = $1
    `, [req.user.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      user: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user',
      error: error.message
    });
  }
});

// ========================================
// DATA ENDPOINTS - View Your Sample Data
// ========================================

// ========================================
// ROUTES CRUD - Complete API for managing routes
// ========================================

// READ ALL - Get all routes
app.get('/api/routes',
  tenantMiddleware.detectOperator,  // Optional: detect operator from subdomain/header
  async (req, res) => {
    try {
      // DEBUG: Log operator context
      console.log('🔍 GET /api/routes - Operator Context:', {
        operatorId: req.operatorId,
        operator: req.operator?.company_name,
        header: req.headers['x-operator-subdomain']
      });

      // Build query with optional operator filter
      let query = `
        SELECT id, origin, destination, distance_km, duration_hours, base_price, stops, is_active, operator_id
        FROM routes
        WHERE is_active = true
      `;
      const params = [];

      // If operator context exists, filter by it
      if (req.operatorId) {
        query += ` AND operator_id = $1`;
        params.push(req.operatorId);
        console.log('✅ Filtering by operator_id:', req.operatorId);
      } else {
        console.log('⚠️  No operator context - returning all routes');
      }

      query += ` ORDER BY origin, destination`;

      const result = await db.query(query, params);
      console.log('📊 Query returned', result.rows.length, 'routes');

      res.json({
        success: true,
        count: result.rows.length,
        operator: req.operator ? req.operator.company_name : 'All Operators',
        routes: result.rows
      });
    } catch (error) {
      console.error('Error fetching routes:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch routes',
        error: error.message
      });
    }
});

// READ ONE - Get a single route by ID
app.get('/api/routes/:id',
  tenantMiddleware.detectOperator,    // Detect operator context
  tenantMiddleware.requireOperator,   // Require operator context for security
  async (req, res) => {
    try {
      // Extract ID from URL parameter
      // Example: /api/routes/1 → id = "1"
      const { id } = req.params;

      // Query database for this specific route with operator filter
      const result = await db.query(`
        SELECT id, origin, destination, distance_km, duration_hours, base_price, stops, is_active, operator_id, created_at, updated_at
        FROM routes
        WHERE id = $1 AND operator_id = $2
      `, [id, req.operatorId]);

      // Check if route was found
      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Route with ID ${id} not found or access denied`
        });
      }

      // Return the route
      res.json({
        success: true,
        route: result.rows[0]
      });
    } catch (error) {
      console.error('Error fetching route:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch route',
        error: error.message
      });
    }
});

// CREATE - Add a new route
app.post('/api/routes',
  authenticateToken,                         // Require login
  authenticateAdmin,                         // Require admin role
  tenantMiddleware.detectOperator,           // Detect operator context
  tenantMiddleware.requireOperator,          // Require operator context
  tenantMiddleware.enforceOperatorAccess,    // Verify user belongs to operator
  async (req, res) => {
    try {
      // Extract data from request body
      // Example: { "origin": "Dhaka", "destination": "Barishal", ... }
      const { origin, destination, distance_km, duration_hours, base_price, stops } = req.body;

      // Validate required fields
      if (!origin || !destination || !distance_km || !duration_hours || !base_price) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields',
          required: ['origin', 'destination', 'distance_km', 'duration_hours', 'base_price']
        });
      }

      // Validate data types and values
      if (distance_km <= 0) {
        return res.status(400).json({
          success: false,
          message: 'distance_km must be greater than 0'
        });
      }

      if (duration_hours <= 0) {
        return res.status(400).json({
          success: false,
          message: 'duration_hours must be greater than 0'
        });
      }

      if (base_price <= 0) {
        return res.status(400).json({
          success: false,
          message: 'base_price must be greater than 0'
        });
      }

      // Insert new route into database WITH operator_id
      // Convert stops array to JSON string for PostgreSQL JSONB field
      const result = await db.query(`
        INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, stops, is_active, operator_id)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
        RETURNING *
      `, [origin, destination, distance_km, duration_hours, base_price, JSON.stringify(stops || []), true, req.operatorId]);

      // Return the newly created route
      res.status(201).json({
        success: true,
        message: 'Route created successfully',
        operator: req.operator.company_name,
        route: result.rows[0]
      });
    } catch (error) {
      console.error('Error creating route:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create route',
        error: error.message
      });
    }
});

// UPDATE - Modify an existing route
app.put('/api/routes/:id',
  authenticateToken,                         // Require login
  authenticateAdmin,                         // Require admin role
  tenantMiddleware.detectOperator,           // Detect operator context
  tenantMiddleware.requireOperator,          // Require operator context
  tenantMiddleware.enforceOperatorAccess,    // Verify user belongs to operator
  async (req, res) => {
    try {
      const { id } = req.params;
      const { origin, destination, distance_km, duration_hours, base_price, stops, is_active } = req.body;

      // Check if route exists AND belongs to operator
      const checkResult = await db.query('SELECT id FROM routes WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);
      if (checkResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Route with ID ${id} not found or access denied`
        });
      }

    // Validate if provided (optional update - only update fields that are sent)
    if (distance_km !== undefined && distance_km <= 0) {
      return res.status(400).json({
        success: false,
        message: 'distance_km must be greater than 0'
      });
    }

    if (duration_hours !== undefined && duration_hours <= 0) {
      return res.status(400).json({
        success: false,
        message: 'duration_hours must be greater than 0'
      });
    }

    if (base_price !== undefined && base_price <= 0) {
      return res.status(400).json({
        success: false,
        message: 'base_price must be greater than 0'
      });
    }

    // Build dynamic UPDATE query (only update fields that were provided)
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (origin !== undefined) {
      updates.push(`origin = $${paramCount++}`);
      values.push(origin);
    }
    if (destination !== undefined) {
      updates.push(`destination = $${paramCount++}`);
      values.push(destination);
    }
    if (distance_km !== undefined) {
      updates.push(`distance_km = $${paramCount++}`);
      values.push(distance_km);
    }
    if (duration_hours !== undefined) {
      updates.push(`duration_hours = $${paramCount++}`);
      values.push(duration_hours);
    }
    if (base_price !== undefined) {
      updates.push(`base_price = $${paramCount++}`);
      values.push(base_price);
    }
    if (stops !== undefined) {
      updates.push(`stops = $${paramCount++}::jsonb`);
      values.push(JSON.stringify(stops));
    }
    if (is_active !== undefined) {
      updates.push(`is_active = $${paramCount++}`);
      values.push(is_active);
    }

    // If no fields to update
    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update'
      });
    }

    // Add ID and operator_id to values array
    values.push(id);
    values.push(req.operatorId);

    // Execute update with operator filter
    const result = await db.query(`
      UPDATE routes
      SET ${updates.join(', ')}
      WHERE id = $${paramCount} AND operator_id = $${paramCount + 1}
      RETURNING *
    `, values);

    res.json({
      success: true,
      message: 'Route updated successfully',
      route: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating route:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update route',
      error: error.message
    });
  }
});

// DELETE - Remove a route
app.delete('/api/routes/:id',
  authenticateToken,                         // Require login
  authenticateAdmin,                         // Require admin role
  tenantMiddleware.detectOperator,           // Detect operator context
  tenantMiddleware.requireOperator,          // Require operator context
  tenantMiddleware.enforceOperatorAccess,    // Verify user belongs to operator
  async (req, res) => {
    try {
      const { id } = req.params;

      // Check if route exists AND belongs to operator
      const checkResult = await db.query('SELECT id FROM routes WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);
      if (checkResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Route with ID ${id} not found or access denied`
        });
      }

      // Check if route has associated trips (from same operator)
      const tripsResult = await db.query(
        'SELECT COUNT(*) as count FROM trips WHERE route_id = $1 AND operator_id = $2',
        [id, req.operatorId]
      );
      const tripCount = parseInt(tripsResult.rows[0].count);

      if (tripCount > 0) {
        // Don't delete - instead mark as inactive (soft delete)
        await db.query('UPDATE routes SET is_active = false WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);

        return res.json({
          success: true,
          message: `Route marked as inactive (has ${tripCount} associated trips)`,
          note: 'Route not deleted to preserve trip history'
        });
      }

      // No trips associated - safe to delete permanently
      await db.query('DELETE FROM routes WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);

      res.json({
        success: true,
        message: 'Route deleted successfully'
      });
    } catch (error) {
      console.error('Error deleting route:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to delete route',
        error: error.message
      });
    }
});

// ========================================
// TRIPS CRUD - Complete API for managing trips
// ========================================

// SEARCH - Advanced trip search with filters (ENHANCED - Day 6!)
app.get('/api/trips/search',
  tenantMiddleware.detectOperator,  // Optional: detect operator from subdomain/header
  async (req, res) => {
    try {
      // Extract query parameters
      const {
        origin,
        destination,
        date,
        busType,
        sort,
        availableOnly,
        minPrice,        // NEW: Minimum price filter
        maxPrice,        // NEW: Maximum price filter
        departureStart,  // NEW: Earliest departure time (HH:MM format)
        departureEnd     // NEW: Latest departure time (HH:MM format)
      } = req.query;

    // Validate required parameters
    if (!origin || !destination) {
      return res.status(400).json({
        success: false,
        message: 'Missing required search parameters',
        required: ['origin', 'destination'],
        optional: ['date', 'busType', 'sort', 'availableOnly', 'minPrice', 'maxPrice', 'departureStart', 'departureEnd']
      });
    }

    // Build dynamic WHERE clauses
    const conditions = [];
    const values = [];
    let paramCount = 1;

    // Filter by operator if detected from subdomain/header (multi-tenancy)
    if (req.operatorId) {
      conditions.push(`r.operator_id = $${paramCount++}`);
      values.push(req.operatorId);
    }

    // Always filter by status
    conditions.push(`t.status = 'scheduled'`);

    // Filter by origin (case-insensitive)
    conditions.push(`LOWER(r.origin) = LOWER($${paramCount++})`);
    values.push(origin);

    // Filter by destination (case-insensitive)
    conditions.push(`LOWER(r.destination) = LOWER($${paramCount++})`);
    values.push(destination);

    // Filter by date (if provided)
    if (date) {
      // Extract date part only (ignore time)
      conditions.push(`DATE(t.departure_time) = DATE($${paramCount++})`);
      values.push(date);
    }

    // Filter by bus type (if provided)
    if (busType && busType !== 'all') {
      conditions.push(`LOWER(t.bus_type) = LOWER($${paramCount++})`);
      values.push(busType);
    }

    // Filter by availability (if requested)
    if (availableOnly === 'true') {
      conditions.push(`t.available_seats > 0`);
    }

    // NEW: Filter by price range (using individual trip price)
    if (minPrice) {
      conditions.push(`t.price >= $${paramCount++}`);
      values.push(parseFloat(minPrice));
    }

    if (maxPrice) {
      conditions.push(`t.price <= $${paramCount++}`);
      values.push(parseFloat(maxPrice));
    }

    // NEW: Filter by departure time range (time of day)
    if (departureStart) {
      // departureStart format: "HH:MM" (e.g., "06:00")
      conditions.push(`EXTRACT(HOUR FROM t.departure_time) * 60 + EXTRACT(MINUTE FROM t.departure_time) >= $${paramCount++}`);
      const [hours, minutes] = departureStart.split(':').map(Number);
      values.push(hours * 60 + minutes);
    }

    if (departureEnd) {
      // departureEnd format: "HH:MM" (e.g., "18:00")
      conditions.push(`EXTRACT(HOUR FROM t.departure_time) * 60 + EXTRACT(MINUTE FROM t.departure_time) <= $${paramCount++}`);
      const [hours, minutes] = departureEnd.split(':').map(Number);
      values.push(hours * 60 + minutes);
    }

    // Build ORDER BY clause (using individual trip price)
    let orderBy = 't.departure_time ASC'; // Default sort
    if (sort === 'price-asc') {
      orderBy = 't.price ASC, t.departure_time ASC';
    } else if (sort === 'price-desc') {
      orderBy = 't.price DESC, t.departure_time ASC';
    } else if (sort === 'time-asc') {
      orderBy = 't.departure_time ASC';
    } else if (sort === 'time-desc') {
      orderBy = 't.departure_time DESC';
    } else if (sort === 'duration-asc') {
      orderBy = 'r.duration_hours ASC, t.departure_time ASC';
    } else if (sort === 'duration-desc') {
      orderBy = 'r.duration_hours DESC, t.departure_time ASC';
    } else if (sort === 'seats-desc') {
      orderBy = 't.available_seats DESC, t.departure_time ASC';
    }

    // Execute search query
    const query = `
      SELECT
        t.id,
        t.route_id,
        t.operator_id,
        r.origin,
        r.destination,
        t.departure_time,
        t.arrival_time,
        t.bus_number,
        t.bus_type,
        t.total_seats,
        t.available_seats,
        t.status,
        t.price as base_price,
        r.distance_km,
        r.duration_hours,
        r.stops
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderBy}
    `;

    const result = await db.query(query, values);

    res.json({
      success: true,
      count: result.rows.length,
      searchCriteria: {
        origin,
        destination,
        date: date || 'any',
        busType: busType || 'any',
        sort: sort || 'time-asc',
        availableOnly: availableOnly === 'true',
        priceRange: {
          min: minPrice || 'any',
          max: maxPrice || 'any'
        },
        departureTime: {
          start: departureStart || 'any',
          end: departureEnd || 'any'
        }
      },
      trips: result.rows
    });
  } catch (error) {
    console.error('Error searching trips:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search trips',
      error: error.message
    });
  }
});

// READ ALL - Get all trips
app.get('/api/trips',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    try {
      const result = await db.query(`
        SELECT
          t.id,
          t.route_id,
          t.operator_id,
          r.origin,
          r.destination,
          t.departure_time,
          t.arrival_time,
          t.bus_number,
          t.bus_type,
          t.total_seats,
          t.available_seats,
          t.status,
          r.base_price
        FROM trips t
        JOIN routes r ON t.route_id = r.id
        WHERE t.status = 'scheduled' AND t.operator_id = $1
        ORDER BY t.departure_time
      `, [req.operatorId]);

      res.json({
        success: true,
        operator: req.operator.company_name,
        count: result.rows.length,
        trips: result.rows
      });
    } catch (error) {
      console.error('Error fetching trips:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch trips',
        error: error.message
      });
    }
});

// READ ONE - Get a single trip by ID
app.get('/api/trips/:id',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    try {
      const { id } = req.params;

      const result = await db.query(`
        SELECT
          t.*,
          r.origin,
          r.destination,
          r.base_price,
          r.stops
        FROM trips t
        JOIN routes r ON t.route_id = r.id
        WHERE t.id = $1 AND t.operator_id = $2
      `, [id, req.operatorId]);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Trip with ID ${id} not found or access denied`
        });
      }

      res.json({
        success: true,
        trip: result.rows[0]
      });
    } catch (error) {
      console.error('Error fetching trip:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch trip',
        error: error.message
      });
    }
});

// CREATE - Add a new trip
app.post('/api/trips',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { route_id, departure_time, arrival_time, bus_number, bus_type, total_seats } = req.body;

      // Validate required fields
      if (!route_id || !departure_time || !arrival_time || !bus_number || !total_seats) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields',
          required: ['route_id', 'departure_time', 'arrival_time', 'bus_number', 'total_seats']
        });
      }

      // Validate route exists AND belongs to operator
      const routeCheck = await db.query('SELECT id FROM routes WHERE id = $1 AND operator_id = $2', [route_id, req.operatorId]);
      if (routeCheck.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Route with ID ${route_id} does not exist or access denied`
        });
      }

    // Validate times
    if (new Date(departure_time) >= new Date(arrival_time)) {
      return res.status(400).json({
        success: false,
        message: 'arrival_time must be after departure_time'
      });
    }

    // Validate total_seats
    if (total_seats <= 0 || total_seats > 100) {
      return res.status(400).json({
        success: false,
        message: 'total_seats must be between 1 and 100'
      });
    }

    // Use a transaction to ensure atomicity
    const client = await db.connect();
    let result;

    try {
      await client.query('BEGIN');

      // Insert new trip with operator_id
      result = await client.query(`
        INSERT INTO trips (route_id, departure_time, arrival_time, bus_number, bus_type, total_seats, available_seats, status, operator_id, price)
        VALUES ($1, $2, $3, $4, $5, $6, $6, 'scheduled', $7, $8)
        RETURNING *
      `, [route_id, departure_time, arrival_time, bus_number, bus_type || 'Standard', total_seats, req.operatorId, req.body.price || 0]);

      const tripId = result.rows[0].id;

      // Check if seats were auto-generated by trigger
      const seatCheck = await client.query('SELECT COUNT(*) FROM seats WHERE trip_id = $1', [tripId]);

      // Only create seats manually if trigger didn't create them
      if (parseInt(seatCheck.rows[0].count) === 0) {
        const seats = [];
        for (let i = 1; i <= total_seats; i++) {
          const rowNum = Math.ceil(i / 4);
          const position = (i - 1) % 4;
          const rowLetter = ['A', 'B', 'C', 'D'][position];
          const seatNumber = `${rowLetter}${rowNum}`;
          const seatType = (position === 0 || position === 3) ? 'window' : 'aisle';

          seats.push(`(${tripId}, '${seatNumber}', '${seatType}', true, false, ${req.operatorId})`);
        }

        if (seats.length > 0) {
          await client.query(`
            INSERT INTO seats (trip_id, seat_number, seat_type, is_available, is_blocked, operator_id)
            VALUES ${seats.join(', ')}
          `);
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    res.status(201).json({
      success: true,
      message: `Trip created successfully with ${total_seats} seats`,
      trip: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating trip:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create trip',
      error: error.message
    });
  }
});

// UPDATE - Modify an existing trip
app.put('/api/trips/:id',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { departure_time, arrival_time, bus_number, bus_type, status } = req.body;

      // Check if trip exists AND belongs to operator
      const checkResult = await db.query('SELECT id FROM trips WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);
      if (checkResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Trip with ID ${id} not found or access denied`
        });
      }

    // Validate times if both provided
    if (departure_time && arrival_time && new Date(departure_time) >= new Date(arrival_time)) {
      return res.status(400).json({
        success: false,
        message: 'arrival_time must be after departure_time'
      });
    }

    // Validate status if provided
    const validStatuses = ['scheduled', 'in_progress', 'completed', 'cancelled'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `status must be one of: ${validStatuses.join(', ')}`
      });
    }

    // Build dynamic update query
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (departure_time !== undefined) {
      updates.push(`departure_time = $${paramCount++}`);
      values.push(departure_time);
    }
    if (arrival_time !== undefined) {
      updates.push(`arrival_time = $${paramCount++}`);
      values.push(arrival_time);
    }
    if (bus_number !== undefined) {
      updates.push(`bus_number = $${paramCount++}`);
      values.push(bus_number);
    }
    if (bus_type !== undefined) {
      updates.push(`bus_type = $${paramCount++}`);
      values.push(bus_type);
    }
    if (status !== undefined) {
      updates.push(`status = $${paramCount++}`);
      values.push(status);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update'
      });
    }

    values.push(id);
    values.push(req.operatorId);

    const result = await db.query(`
      UPDATE trips
      SET ${updates.join(', ')}
      WHERE id = $${paramCount} AND operator_id = $${paramCount + 1}
      RETURNING *
    `, values);

    res.json({
      success: true,
      message: 'Trip updated successfully',
      trip: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating trip:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update trip',
      error: error.message
    });
  }
});

// DELETE - Cancel/Delete a trip
app.delete('/api/trips/:id',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { id } = req.params;

      // Check if trip exists AND belongs to operator
      const checkResult = await db.query('SELECT id, status FROM trips WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);
      if (checkResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Trip with ID ${id} not found or access denied`
        });
      }

      // Check if trip has bookings (from same operator)
      const bookingsResult = await db.query('SELECT COUNT(*) as count FROM bookings WHERE trip_id = $1 AND operator_id = $2', [id, req.operatorId]);
      const bookingCount = parseInt(bookingsResult.rows[0].count);

      if (bookingCount > 0) {
        // Don't delete - change status to 'cancelled'
        await db.query('UPDATE trips SET status = $1 WHERE id = $2 AND operator_id = $3', ['cancelled', id, req.operatorId]);

        return res.json({
          success: true,
          message: `Trip cancelled (has ${bookingCount} bookings)`,
          note: 'Trip marked as cancelled to preserve booking history'
        });
      }

      // No bookings - safe to delete trip and its seats
      await db.query('DELETE FROM seats WHERE trip_id = $1 AND operator_id = $2', [id, req.operatorId]);
      await db.query('DELETE FROM trips WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);

    res.json({
      success: true,
      message: 'Trip and associated seats deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting trip:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete trip',
      error: error.message
    });
  }
});

// Get seats for a specific trip
app.get('/api/trips/:id/seats',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    try {
      const { id } = req.params;

      // Check if trip exists AND belongs to operator
      const tripCheck = await db.query('SELECT id FROM trips WHERE id = $1 AND operator_id = $2', [id, req.operatorId]);
      if (tripCheck.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Trip with ID ${id} not found or access denied`
        });
      }

      const result = await db.query(`
        SELECT id, seat_number, seat_type, is_available, is_blocked, blocked_until, operator_id
        FROM seats
        WHERE trip_id = $1 AND operator_id = $2
        ORDER BY seat_number
      `, [id, req.operatorId]);

    res.json({
      success: true,
      trip_id: parseInt(id),
      total_seats: result.rows.length,
      seats: result.rows
    });
  } catch (error) {
    console.error('Error fetching seats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seats',
      error: error.message
    });
  }
});

// ========================================
// BOOKINGS CRUD - Complete booking system
// ========================================

// Get all bookings
app.get('/api/bookings',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    try {
      const result = await db.query(`
        SELECT
          b.booking_reference,
          b.passenger_name,
          b.passenger_phone,
          r.origin || ' → ' || r.destination AS route,
          t.departure_time,
          string_agg(s.seat_number, ', ' ORDER BY s.seat_number) AS seat_number,
          b.total_price,
          b.payment_status,
          b.booking_status,
          b.booked_at
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        LEFT JOIN booking_seats bs ON b.id = bs.booking_id
        LEFT JOIN seats s ON bs.seat_id = s.id
        WHERE b.operator_id = $1
        GROUP BY b.id, b.booking_reference, b.passenger_name, b.passenger_phone,
                 r.origin, r.destination, t.departure_time, b.total_price,
                 b.payment_status, b.booking_status, b.booked_at
        ORDER BY b.booked_at DESC
      `, [req.operatorId]);

      res.json({
        success: true,
        operator: req.operator.company_name,
        count: result.rows.length,
        bookings: result.rows
      });
    } catch (error) {
      console.error('Error fetching bookings:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch bookings',
        error: error.message
      });
    }
  });

// GET MY BOOKINGS - Day 5 Feature! (User-specific bookings)
// IMPORTANT: This route MUST come before /api/bookings/:reference
// Otherwise Express will match "my" as a booking reference parameter!
app.get('/api/bookings/my',
  authenticateToken,
  tenantMiddleware.detectOperator,  // Optional: filter by operator if detected
  async (req, res) => {
    try {
      const user_id = req.user.id; // Get user ID from JWT token

      // Build query with optional operator filter
      let query = `
        SELECT DISTINCT ON (b.booking_reference)
          b.booking_reference,
          b.passenger_name,
          b.passenger_phone,
          b.passenger_email,
          b.num_passengers,
          b.total_price,
          b.payment_status,
          b.payment_method,
          b.booking_status,
          b.booked_at,
          t.departure_time,
          t.arrival_time,
          t.bus_number,
          t.bus_type,
          r.origin,
          r.destination,
          r.distance_km,
          r.duration_hours,
          p.card_type,
          p.card_last_four,
          (
            SELECT array_agg(s2.seat_number ORDER BY s2.seat_number)
            FROM bookings b2
            JOIN seats s2 ON b2.seat_id = s2.id
            WHERE b2.booking_reference = b.booking_reference
          ) as seat_numbers
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        JOIN seats s ON b.seat_id = s.id
        LEFT JOIN payments p ON b.booking_reference = p.booking_reference AND p.status = 'completed'
        WHERE b.user_id = $1
      `;

      const params = [user_id];

      // If operator context exists, filter by it
      if (req.operatorId) {
        query += ` AND b.operator_id = $2`;
        params.push(req.operatorId);
      }

      query += ` ORDER BY b.booking_reference, t.departure_time DESC`;

      const result = await db.query(query, params);

      res.json({
        success: true,
        count: result.rows.length,
        bookings: result.rows
      });
    } catch (error) {
      console.error('Error fetching user bookings:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch your bookings',
        error: error.message
      });
    }
  });

// Get booking by reference
app.get('/api/bookings/:reference',
  tenantMiddleware.detectOperator,  // Optional: detect operator context
  async (req, res) => {
    try {
      const { reference } = req.params;

      // Build query with optional operator filter
      let query = `
        SELECT
          b.*,
          t.departure_time,
          t.arrival_time,
          t.bus_number,
          t.bus_type,
          r.origin,
          r.destination,
          r.distance_km,
          r.duration_hours,
          r.stops,
          s.seat_number,
          s.seat_type
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        JOIN seats s ON b.seat_id = s.id
        WHERE b.booking_reference = $1
      `;

      const params = [reference];

      // If operator context exists, verify booking belongs to operator
      if (req.operatorId) {
        query += ` AND b.operator_id = $2`;
        params.push(req.operatorId);
      }

      const result = await db.query(query, params);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: `Booking with reference ${reference} not found or access denied`
        });
      }

      res.json({
        success: true,
        booking: result.rows[0]
      });
    } catch (error) {
      console.error('Error fetching booking:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch booking',
        error: error.message
      });
    }
  });

// CREATE BOOKING - Multi-seat booking using database function
app.post('/api/bookings',
  authenticateToken,
  tenantMiddleware.detectOperator,  // Optional: detect operator context for validation
  async (req, res) => {
    const client = await db.connect();

  try {
    const { trip_id, seat_ids, passenger_name, passenger_phone, passenger_email, payment_method } = req.body;
    const user_id = req.user.id; // Get user ID from JWT token

    // Validate required fields
    if (!trip_id || !seat_ids || !passenger_name || !passenger_phone) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
        required: ['trip_id', 'seat_ids', 'passenger_name', 'passenger_phone']
      });
    }

    // Validate seat_ids is an array
    if (!Array.isArray(seat_ids) || seat_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'seat_ids must be a non-empty array'
      });
    }

    // Get operator_id from trip
    const tripResult = await client.query(`
      SELECT r.operator_id
      FROM trips t
      JOIN routes r ON t.route_id = r.id
      WHERE t.id = $1
    `, [trip_id]);

    if (tripResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Trip with ID ${trip_id} not found`
      });
    }

    const operator_id = tripResult.rows[0].operator_id;

    // Get trip price to calculate total
    const tripPriceResult = await client.query(`
      SELECT price FROM trips WHERE id = $1
    `, [trip_id]);

    const pricePerSeat = parseFloat(tripPriceResult.rows[0].price);
    const totalPrice = (pricePerSeat * seat_ids.length).toFixed(2);

    // Determine agent_id if user is an agent
    const agent_id = req.user.role_type === 'agent' ? user_id : null;

    // Start transaction
    await client.query('BEGIN');

    // Call create_multi_seat_booking function with explicit type casts
    const bookingResult = await client.query(`
      SELECT * FROM create_multi_seat_booking(
        $1::INTEGER,
        $2::INTEGER,
        $3::INTEGER[],
        $4::TEXT[],
        $5::VARCHAR(100),
        $6::VARCHAR(20),
        $7::VARCHAR(100),
        $8::DECIMAL(10,2),
        $9::VARCHAR(50)
      )
    `, [
      operator_id,
      trip_id,
      seat_ids,
      null,  // passenger_names array (null = use primary passenger for all)
      passenger_name,
      passenger_phone,
      passenger_email || null,
      totalPrice,
      payment_method || 'cash'
    ]);

    const booking = bookingResult.rows[0];

    // If booking was made by an agent, update the booking with agent info and calculate commission
    if (agent_id) {
      // Update booking with agent_id and user_id
      await client.query(`
        UPDATE bookings
        SET agent_id = $1, user_id = $2
        WHERE id = $3
      `, [agent_id, user_id, booking.booking_id]);

      // Calculate agent commission
      await client.query(
        'SELECT calculate_agent_commission($1, $2, $3)',
        [booking.booking_id, agent_id, totalPrice]
      );
    } else {
      // Update booking with user_id
      await client.query(`
        UPDATE bookings
        SET user_id = $1
        WHERE id = $2
      `, [user_id, booking.booking_id]);
    }

    // Commit transaction
    await client.query('COMMIT');

    // Fetch complete booking details with seat numbers
    const completeBooking = await db.query(`
      SELECT
        b.id,
        b.booking_reference,
        b.passenger_name,
        b.passenger_phone,
        b.passenger_email,
        b.num_seats,
        b.total_price,
        b.payment_status,
        b.payment_method,
        b.booking_status,
        b.booked_at,
        b.user_id,
        b.agent_id,
        b.agent_commission_amount,
        t.departure_time,
        t.arrival_time,
        t.bus_number,
        t.bus_type,
        t.price as price_per_seat,
        r.origin,
        r.destination,
        r.distance_km,
        r.duration_hours,
        (
          SELECT json_agg(json_build_object(
            'seat_id', bs.seat_id,
            'seat_number', s.seat_number,
            'seat_type', s.seat_type
          ) ORDER BY s.seat_number)
          FROM booking_seats bs
          JOIN seats s ON bs.seat_id = s.id
          WHERE bs.booking_id = b.id
        ) as seats
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      WHERE b.booking_reference = $1
    `, [booking.booking_reference]);

    res.status(201).json({
      success: true,
      message: 'Booking created successfully!',
      booking: completeBooking.rows[0]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating booking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create booking',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// CANCEL BOOKING
app.delete('/api/bookings/:reference',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    const client = await db.connect();

    try {
      const { reference } = req.params;

      await client.query('BEGIN');

      // Get booking details - validate belongs to operator
      const bookingResult = await client.query(`
        SELECT b.*, t.departure_time, t.status as trip_status
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        WHERE b.booking_reference = $1 AND b.operator_id = $2
        FOR UPDATE
      `, [reference, req.operatorId]);

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: `Booking with reference ${reference} not found or access denied`
      });
    }

    const booking = bookingResult.rows[0];

    // Check if already cancelled
    if (booking.booking_status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Booking is already cancelled'
      });
    }

    // Check if trip has already departed
    if (new Date(booking.departure_time) < new Date()) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel booking for trip that has already departed'
      });
    }

    // Get all bookings with this reference (multiple seats)
    const allBookings = await client.query(`
      SELECT seat_id FROM bookings WHERE booking_reference = $1 AND operator_id = $2
    `, [reference, req.operatorId]);

    const seatIds = allBookings.rows.map(b => b.seat_id);

    // Cancel bookings
    await client.query(`
      UPDATE bookings
      SET booking_status = 'cancelled', payment_status = 'refunded'
      WHERE booking_reference = $1 AND operator_id = $2
    `, [reference, req.operatorId]);

    // Release seats
    await client.query(`
      UPDATE seats
      SET is_available = true
      WHERE id = ANY($1::int[]) AND operator_id = $2
    `, [seatIds, req.operatorId]);

    // Update trip available seats
    await client.query(`
      UPDATE trips
      SET available_seats = available_seats + $1
      WHERE id = $2 AND operator_id = $3
    `, [seatIds.length, booking.trip_id, req.operatorId]);

    await client.query('COMMIT');

    res.json({
      success: true,
      message: 'Booking cancelled successfully',
      booking_reference: reference,
      seats_released: seatIds.length,
      refund_amount: booking.total_price
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error cancelling booking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to cancel booking',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// ========================================
// SEAT HOLD/LOCK SYSTEM - Day 3 Feature!
// ========================================

// HOLD SEATS - Temporarily lock seats for 10 minutes during checkout
app.post('/api/seats/hold',
  tenantMiddleware.detectOperator,  // Optional: detect operator context
  async (req, res) => {
    const client = await db.connect();

    try {
      const { trip_id, seat_ids } = req.body;

      // Validate required fields
      if (!trip_id || !seat_ids) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields',
          required: ['trip_id', 'seat_ids']
        });
      }

      // Validate seat_ids is an array
      if (!Array.isArray(seat_ids) || seat_ids.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'seat_ids must be a non-empty array'
        });
      }

      await client.query('BEGIN');

      // Check if trip exists (with optional operator filter)
      let tripQuery = 'SELECT id, operator_id FROM trips WHERE id = $1 AND status = $2';
      const tripParams = [trip_id, 'scheduled'];

      if (req.operatorId) {
        tripQuery += ' AND operator_id = $3';
        tripParams.push(req.operatorId);
      }

      const tripResult = await client.query(tripQuery, tripParams);
      if (tripResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: `Trip with ID ${trip_id} not found or not available`
        });
      }

      const operator_id = tripResult.rows[0].operator_id;

      // Check seat availability with row locking
      const seatsResult = await client.query(`
        SELECT id, seat_number, is_available, is_blocked, blocked_until
        FROM seats
        WHERE trip_id = $1 AND id = ANY($2::int[]) AND operator_id = $3
        FOR UPDATE
      `, [trip_id, seat_ids, operator_id]);

    // Validate all seat IDs exist
    if (seatsResult.rows.length !== seat_ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'One or more seat IDs are invalid'
      });
    }

    // Check if any seat is unavailable or currently blocked by someone else
    const unavailableSeats = [];
    const now = new Date();

    for (const seat of seatsResult.rows) {
      // Seat is permanently booked
      if (!seat.is_available) {
        unavailableSeats.push({ seat_number: seat.seat_number, reason: 'already booked' });
      }
      // Seat is blocked by someone else and block hasn't expired
      else if (seat.is_blocked && seat.blocked_until && new Date(seat.blocked_until) > now) {
        unavailableSeats.push({ seat_number: seat.seat_number, reason: 'temporarily held by another user' });
      }
    }

    if (unavailableSeats.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Some seats are not available',
        unavailableSeats
      });
    }

    // Calculate block expiry time (10 minutes from now)
    const holdDurationMinutes = 10;
    const blockedUntil = new Date(Date.now() + holdDurationMinutes * 60 * 1000);

    // Lock the seats
    await client.query(`
      UPDATE seats
      SET is_blocked = true, blocked_until = $1
      WHERE id = ANY($2::int[])
    `, [blockedUntil, seat_ids]);

    await client.query('COMMIT');

    res.json({
      success: true,
      message: `Seats held successfully for ${holdDurationMinutes} minutes`,
      trip_id,
      seats_held: seat_ids.length,
      blocked_until: blockedUntil,
      expires_in_seconds: holdDurationMinutes * 60,
      note: `Complete your booking before ${blockedUntil.toLocaleTimeString()} or seats will be auto-released`
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error holding seats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to hold seats',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// RELEASE SEATS - Manually release held seats (user cancels checkout)
app.post('/api/seats/release',
  tenantMiddleware.detectOperator,  // Optional: detect operator context
  async (req, res) => {
    const client = await db.connect();

    try {
      const { trip_id, seat_ids } = req.body;

      // Validate required fields
      if (!trip_id || !seat_ids) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields',
          required: ['trip_id', 'seat_ids']
        });
      }

      // Validate seat_ids is an array
      if (!Array.isArray(seat_ids) || seat_ids.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'seat_ids must be a non-empty array'
        });
      }

      await client.query('BEGIN');

      // Verify trip exists and get operator_id (with optional filter)
      let tripQuery = 'SELECT operator_id FROM trips WHERE id = $1';
      const tripParams = [trip_id];

      if (req.operatorId) {
        tripQuery += ' AND operator_id = $2';
        tripParams.push(req.operatorId);
      }

      const tripResult = await client.query(tripQuery, tripParams);
      if (tripResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: 'Trip not found or access denied'
        });
      }

      const operator_id = tripResult.rows[0].operator_id;

      // Check seats exist and get their current status
      const seatsResult = await client.query(`
        SELECT id, seat_number, is_available, is_blocked
        FROM seats
        WHERE trip_id = $1 AND id = ANY($2::int[]) AND operator_id = $3
        FOR UPDATE
      `, [trip_id, seat_ids, operator_id]);

    if (seatsResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'No seats found with provided IDs'
      });
    }

    // Release seats that are blocked (unblock them)
    const releaseResult = await client.query(`
      UPDATE seats
      SET is_blocked = false, blocked_until = NULL
      WHERE trip_id = $1
        AND id = ANY($2::int[])
        AND operator_id = $3
        AND is_blocked = true
        AND is_available = true
      RETURNING id, seat_number
    `, [trip_id, seat_ids, operator_id]);

    await client.query('COMMIT');

    if (releaseResult.rows.length === 0) {
      return res.json({
        success: true,
        message: 'No held seats to release (seats may already be released or permanently booked)',
        seats_released: 0
      });
    }

    res.json({
      success: true,
      message: 'Seats released successfully',
      seats_released: releaseResult.rows.length,
      released_seat_numbers: releaseResult.rows.map(s => s.seat_number)
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error releasing seats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to release seats',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// ========================================
// ADMIN DASHBOARD - Day 7 Feature!
// ========================================

// Admin: Get Dashboard Statistics
app.get('/api/admin/dashboard',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      // Get various statistics for the dashboard - filtered by operator
      const stats = await db.query(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE role_type = 'passenger' AND operator_id = $1) as total_customers,
          (SELECT COUNT(*) FROM routes WHERE is_active = true AND operator_id = $1) as active_routes,
          (SELECT COUNT(*) FROM trips WHERE status = 'scheduled' AND operator_id = $1) as scheduled_trips,
          (SELECT COUNT(*) FROM bookings WHERE booking_status = 'confirmed' AND operator_id = $1) as total_bookings,
          (SELECT COALESCE(SUM(total_price), 0) FROM bookings WHERE payment_status = 'paid' AND operator_id = $1) as total_revenue,
          (SELECT COUNT(*) FROM bookings WHERE DATE(booked_at) = CURRENT_DATE AND operator_id = $1) as today_bookings,
          (SELECT COALESCE(SUM(total_price), 0) FROM bookings WHERE DATE(booked_at) = CURRENT_DATE AND payment_status = 'paid' AND operator_id = $1) as today_revenue
      `, [req.operatorId]);

      // Get recent bookings - filtered by operator
      const recentBookings = await db.query(`
        SELECT DISTINCT ON (b.booking_reference)
          b.booking_reference,
          b.passenger_name,
          b.total_price,
          b.booking_status,
          b.booked_at,
          r.origin || ' → ' || r.destination as route,
          t.departure_time
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        WHERE b.operator_id = $1
        ORDER BY b.booking_reference, b.booked_at DESC
        LIMIT 10
      `, [req.operatorId]);

      // Get popular routes - filtered by operator
      const popularRoutes = await db.query(`
        SELECT
          r.origin,
          r.destination,
          COUNT(b.id) as booking_count,
          SUM(b.total_price) as revenue
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        WHERE b.booking_status = 'confirmed' AND b.operator_id = $1
        GROUP BY r.id, r.origin, r.destination
        ORDER BY booking_count DESC
        LIMIT 5
      `, [req.operatorId]);

    res.json({
      success: true,
      data: {
        statistics: stats.rows[0],
        recentBookings: recentBookings.rows,
        popularRoutes: popularRoutes.rows
      }
    });
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard data',
      error: error.message
    });
  }
});

// Admin: Get All Bookings with Filters
app.get('/api/admin/bookings',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { status, date, route } = req.query;

      let query = `
        SELECT
          b.booking_reference,
          b.passenger_name,
          b.passenger_phone,
          b.passenger_email,
          b.num_passengers,
          b.total_price,
          b.payment_status,
          b.payment_method,
          b.booking_status,
          b.booked_at,
          t.departure_time,
          t.bus_number,
          r.origin,
          r.destination,
          u.email as user_email,
          array_agg(s.seat_number ORDER BY s.seat_number) as seat_numbers
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        LEFT JOIN booking_seats bs ON b.id = bs.booking_id
        LEFT JOIN seats s ON bs.seat_id = s.id
        LEFT JOIN users u ON b.user_id = u.id
        WHERE b.operator_id = $1
      `;

      const values = [req.operatorId];
      let paramCount = 2;

      if (status) {
        query += ` AND b.booking_status = $${paramCount++}`;
        values.push(status);
      }

      if (date) {
        query += ` AND DATE(b.booked_at) = DATE($${paramCount++})`;
        values.push(date);
      }

      query += ` GROUP BY b.booking_reference, b.passenger_name, b.passenger_phone, b.passenger_email, b.num_passengers, b.total_price, b.payment_status, b.payment_method, b.booking_status, b.booked_at, t.departure_time, t.bus_number, r.origin, r.destination, u.email ORDER BY b.booked_at DESC`;

      const result = await db.query(query, values);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch bookings',
      error: error.message
    });
  }
});

// Admin: Update Booking Status
app.put('/api/admin/bookings/:reference',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { reference } = req.params;
      const { booking_status, payment_status } = req.body;

      const validBookingStatuses = ['confirmed', 'cancelled', 'completed'];
      const validPaymentStatuses = ['pending', 'paid', 'refunded'];

      if (booking_status && !validBookingStatuses.includes(booking_status)) {
        return res.status(400).json({
          success: false,
          message: `booking_status must be one of: ${validBookingStatuses.join(', ')}`
        });
      }

      if (payment_status && !validPaymentStatuses.includes(payment_status)) {
        return res.status(400).json({
          success: false,
          message: `payment_status must be one of: ${validPaymentStatuses.join(', ')}`
        });
      }

      const updates = [];
      const values = [];
      let paramCount = 1;

      if (booking_status) {
        updates.push(`booking_status = $${paramCount++}`);
        values.push(booking_status);
      }

      if (payment_status) {
        updates.push(`payment_status = $${paramCount++}`);
        values.push(payment_status);
      }

      if (updates.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No fields to update'
        });
      }

      values.push(reference);
      values.push(req.operatorId);

      await db.query(`
        UPDATE bookings
        SET ${updates.join(', ')}
        WHERE booking_reference = $${paramCount} AND operator_id = $${paramCount + 1}
      `, values);

    res.json({
      success: true,
      message: 'Booking updated successfully'
    });
  } catch (error) {
    console.error('Error updating booking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update booking',
      error: error.message
    });
  }
});

// Admin: Get All Users
app.get('/api/admin/users',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const result = await db.query(`
        SELECT
          u.id,
          u.email,
          u.full_name,
          u.phone,
          u.role_type,
          u.is_active,
          u.is_verified,
          u.created_at,
          u.last_login,
          (SELECT COUNT(*) FROM bookings WHERE user_id = u.id AND operator_id = $1) as total_bookings,
          (SELECT COALESCE(SUM(total_price), 0) FROM bookings WHERE user_id = u.id AND operator_id = $1 AND payment_status = 'paid') as total_spent
        FROM users u
        WHERE u.operator_id = $1
        ORDER BY u.created_at DESC
      `, [req.operatorId]);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch users',
      error: error.message
    });
  }
});

// Admin: Get Revenue Report
app.get('/api/admin/revenue',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { period = 'week' } = req.query;

      let dateFilter = '';
      let operatorFilter = `operator_id = ${req.operatorId}`;

      if (period === 'today') {
        dateFilter = `DATE(booked_at) = CURRENT_DATE`;
      } else if (period === 'week') {
        dateFilter = `booked_at >= CURRENT_DATE - INTERVAL '7 days'`;
      } else if (period === 'month') {
        dateFilter = `booked_at >= CURRENT_DATE - INTERVAL '30 days'`;
      } else if (period === 'year') {
        dateFilter = `booked_at >= CURRENT_DATE - INTERVAL '365 days'`;
      }

      // Revenue by date - filtered by operator
      const revenueByDate = await db.query(`
        SELECT
          DATE(booked_at) as date,
          COUNT(DISTINCT booking_reference) as booking_count,
          SUM(total_price) as revenue
        FROM bookings
        WHERE ${operatorFilter}
        ${dateFilter ? `AND ${dateFilter}` : ''}
        AND payment_status = 'paid'
        GROUP BY DATE(booked_at)
        ORDER BY date DESC
      `);

      // Revenue by route - filtered by operator
      const revenueByRoute = await db.query(`
        SELECT
          r.origin || ' → ' || r.destination as route,
          r.origin,
          r.destination,
          COUNT(DISTINCT b.booking_reference) as booking_count,
          SUM(b.total_price) as revenue
        FROM bookings b
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        WHERE b.${operatorFilter}
        ${dateFilter ? `AND ${dateFilter.replace('booked_at', 'b.booked_at')}` : ''}
        AND b.payment_status = 'paid'
        GROUP BY r.id, r.origin, r.destination
        ORDER BY revenue DESC
      `);

      // Total summary - filtered by operator
      const summary = await db.query(`
        SELECT
          COUNT(DISTINCT booking_reference) as total_bookings,
          COALESCE(SUM(total_price), 0) as total_revenue,
          COALESCE(AVG(total_price), 0) as average_booking_value,
          COUNT(DISTINCT user_id) as unique_customers
        FROM bookings
        WHERE ${operatorFilter}
        ${dateFilter ? `AND ${dateFilter}` : ''}
        AND payment_status = 'paid'
      `);

      // Revenue by agent - filtered by operator
      const revenueByAgent = await db.query(`
        SELECT
          a.id as agent_id,
          a.full_name as agent_name,
          a.agent_code,
          a.commission_rate,
          COUNT(DISTINCT b.booking_reference) as booking_count,
          SUM(b.total_price) as revenue,
          SUM(b.total_price * a.commission_rate / 100) as total_commission
        FROM bookings b
        JOIN agents a ON b.agent_id = a.id
        WHERE b.${operatorFilter}
        ${dateFilter ? `AND ${dateFilter.replace('booked_at', 'b.booked_at')}` : ''}
        AND b.payment_status = 'paid'
        AND b.agent_id IS NOT NULL
        GROUP BY a.id, a.full_name, a.agent_code, a.commission_rate
        ORDER BY revenue DESC
      `);

    res.json({
      success: true,
      period,
      data: {
        summary: summary.rows[0],
        revenueByDate: revenueByDate.rows,
        revenueByRoute: revenueByRoute.rows,
        revenueByAgent: revenueByAgent.rows
      }
    });
  } catch (error) {
    console.error('Error fetching revenue report:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch revenue report',
      error: error.message
    });
  }
});

// ===== MAINTENANCE LOGS MANAGEMENT =====

// GET all maintenance logs for operator
app.get('/api/admin/maintenance', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { bus_id } = req.query;

    let query = `
      SELECT
        m.*,
        b.bus_number,
        b.registration_no
      FROM bus_maintenance_logs m
      JOIN buses b ON m.bus_id = b.id
      WHERE m.operator_id = $1
    `;

    const values = [req.operatorId];

    if (bus_id) {
      query += ` AND m.bus_id = $2`;
      values.push(bus_id);
    }

    query += ` ORDER BY m.start_date DESC`;

    const result = await db.query(query, values);

    res.json({
      success: true,
      logs: result.rows
    });
  } catch (error) {
    console.error('Error fetching maintenance logs:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch maintenance logs'
    });
  }
});

// CREATE new maintenance log
app.post('/api/admin/maintenance', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const {
      bus_id,
      maintenance_type,
      description,
      cost,
      service_provider,
      mechanic_name,
      start_date,
      completion_date,
      status,
      odometer_reading_km,
      parts_replaced,
      notes
    } = req.body;

    if (!bus_id || !maintenance_type || !description || !start_date) {
      return res.status(400).json({
        success: false,
        message: 'Bus, type, description, and start date are required'
      });
    }

    const result = await db.query(`
      INSERT INTO bus_maintenance_logs (
        operator_id, bus_id, maintenance_type, description,
        cost, service_provider, mechanic_name, start_date,
        completion_date, status, odometer_reading_km,
        parts_replaced, notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `, [
      req.operatorId, bus_id, maintenance_type, description,
      cost || 0, service_provider, mechanic_name, start_date,
      completion_date, status || 'scheduled', odometer_reading_km,
      parts_replaced || '[]', notes
    ]);

    // Update bus last_service_date if completed
    if (status === 'completed' && completion_date) {
      await db.query(`
        UPDATE buses
        SET last_service_date = $1
        WHERE id = $2 AND operator_id = $3
      `, [completion_date, bus_id, req.operatorId]);
    }

    res.json({
      success: true,
      message: 'Maintenance log created successfully',
      log: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating maintenance log:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create maintenance log'
    });
  }
});

// UPDATE maintenance log
app.put('/api/admin/maintenance/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      maintenance_type,
      description,
      cost,
      service_provider,
      mechanic_name,
      start_date,
      completion_date,
      status,
      odometer_reading_km,
      parts_replaced,
      notes
    } = req.body;

    const result = await db.query(`
      UPDATE bus_maintenance_logs
      SET
        maintenance_type = COALESCE($1, maintenance_type),
        description = COALESCE($2, description),
        cost = COALESCE($3, cost),
        service_provider = COALESCE($4, service_provider),
        mechanic_name = COALESCE($5, mechanic_name),
        start_date = COALESCE($6, start_date),
        completion_date = COALESCE($7, completion_date),
        status = COALESCE($8, status),
        odometer_reading_km = COALESCE($9, odometer_reading_km),
        parts_replaced = COALESCE($10, parts_replaced),
        notes = COALESCE($11, notes),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $12 AND operator_id = $13
      RETURNING *
    `, [
      maintenance_type, description, cost, service_provider,
      mechanic_name, start_date, completion_date, status,
      odometer_reading_km, parts_replaced, notes,
      id, req.operatorId
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance log not found'
      });
    }

    // Update bus last_service_date if status changed to completed
    if (status === 'completed' && completion_date) {
      const log = result.rows[0];
      await db.query(`
        UPDATE buses
        SET last_service_date = $1
        WHERE id = $2 AND operator_id = $3
      `, [completion_date, log.bus_id, req.operatorId]);
    }

    res.json({
      success: true,
      message: 'Maintenance log updated successfully',
      log: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating maintenance log:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update maintenance log'
    });
  }
});

// DELETE maintenance log
app.delete('/api/admin/maintenance/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(`
      DELETE FROM bus_maintenance_logs
      WHERE id = $1 AND operator_id = $2
      RETURNING *
    `, [id, req.operatorId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance log not found'
      });
    }

    res.json({
      success: true,
      message: 'Maintenance log deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting maintenance log:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete maintenance log'
    });
  }
});

// ===== ADMIN USERS MANAGEMENT =====

// GET all admin users for operator
app.get('/api/admin/admin-users', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        email,
        full_name,
        phone,
        role_type,
        is_active,
        is_verified,
        created_at,
        last_login
      FROM users
      WHERE operator_id = $1
      AND role_type IN ('admin', 'operator_admin', 'manager')
      ORDER BY created_at DESC
    `, [req.operatorId]);

    res.json({
      success: true,
      users: result.rows
    });
  } catch (error) {
    console.error('Error fetching admin users:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch admin users'
    });
  }
});

// CREATE new admin user
app.post('/api/admin/admin-users', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { email, full_name, phone, password, role_type } = req.body;

    // Validate required fields
    if (!email || !full_name || !password || !role_type) {
      return res.status(400).json({
        success: false,
        message: 'Email, full name, password, and role are required'
      });
    }

    // Check if user already exists
    const existing = await db.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert new admin user
    const result = await db.query(`
      INSERT INTO users (
        email, password, full_name, phone, role_type,
        operator_id, is_active, is_verified
      )
      VALUES ($1, $2, $3, $4, $5, $6, true, true)
      RETURNING id, email, full_name, phone, role_type, is_active, created_at
    `, [email, hashedPassword, full_name, phone, role_type, req.operatorId]);

    res.json({
      success: true,
      message: 'Admin user created successfully',
      user: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating admin user:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create admin user'
    });
  }
});

// UPDATE admin user
app.put('/api/admin/admin-users/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, phone, role_type, is_active } = req.body;

    // Verify user belongs to operator
    const userCheck = await db.query(
      'SELECT id FROM users WHERE id = $1 AND operator_id = $2',
      [id, req.operatorId]
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update user
    const result = await db.query(`
      UPDATE users
      SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        role_type = COALESCE($3, role_type),
        is_active = COALESCE($4, is_active)
      WHERE id = $5 AND operator_id = $6
      RETURNING id, email, full_name, phone, role_type, is_active
    `, [full_name, phone, role_type, is_active, id, req.operatorId]);

    res.json({
      success: true,
      message: 'User updated successfully',
      user: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating admin user:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update admin user'
    });
  }
});

// DEACTIVATE admin user
app.delete('/api/admin/admin-users/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // Verify user belongs to operator
    const userCheck = await db.query(
      'SELECT id FROM users WHERE id = $1 AND operator_id = $2',
      [id, req.operatorId]
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Deactivate user (soft delete)
    await db.query(`
      UPDATE users
      SET is_active = false
      WHERE id = $1 AND operator_id = $2
    `, [id, req.operatorId]);

    res.json({
      success: true,
      message: 'User deactivated successfully'
    });
  } catch (error) {
    console.error('Error deactivating admin user:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to deactivate admin user'
    });
  }
});

// Admin: Manage Trip Schedule (Get all trips including cancelled)
app.get('/api/admin/trips',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { status, date } = req.query;

      let query = `
        SELECT
          t.id,
          t.route_id,
          r.origin,
          r.destination,
          t.departure_time,
          t.arrival_time,
          t.bus_number,
          t.bus_type,
          t.price,
          t.total_seats,
          t.available_seats,
          t.status,
          t.created_at,
          (SELECT COUNT(DISTINCT booking_reference) FROM bookings WHERE trip_id = t.id AND operator_id = $1) as booking_count
        FROM trips t
        JOIN routes r ON t.route_id = r.id
        WHERE t.operator_id = $1
      `;

      const values = [req.operatorId];
      let paramCount = 2;

      if (status) {
        query += ` AND t.status = $${paramCount++}`;
        values.push(status);
      }

      if (date) {
        query += ` AND DATE(t.departure_time) = DATE($${paramCount++})`;
        values.push(date);
      }

      query += ` ORDER BY t.departure_time DESC`;

      const result = await db.query(query, values);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching trips:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch trips',
      error: error.message
    });
  }
});

// ========================================
// PAYMENT INTEGRATION - Day 8 Feature!
// ========================================

// Initialize SSL Commerz
const store_id = process.env.SSLCOMMERZ_STORE_ID;
const store_passwd = process.env.SSLCOMMERZ_STORE_PASSWORD;
const is_live = process.env.SSLCOMMERZ_IS_LIVE === 'true'; // false for sandbox

// INITIATE PAYMENT - Start payment session
app.post('/api/payment/initiate', authenticateToken, async (req, res) => {
  try {
    const { booking_reference } = req.body;
    const user_id = req.user.id;

    // Validate required fields
    if (!booking_reference) {
      return res.status(400).json({
        success: false,
        message: 'Missing required field: booking_reference'
      });
    }

    // Get booking details
    const bookingResult = await db.query(`
      SELECT DISTINCT ON (b.booking_reference)
        b.booking_reference,
        b.passenger_name,
        b.passenger_phone,
        b.passenger_email,
        b.total_price,
        b.booking_status,
        b.payment_status,
        b.user_id,
        t.departure_time,
        r.origin,
        r.destination
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      WHERE b.booking_reference = $1
      ORDER BY b.booking_reference
    `, [booking_reference]);

    if (bookingResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    const booking = bookingResult.rows[0];

    // Verify booking belongs to this user
    if (booking.user_id !== user_id) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to pay for this booking'
      });
    }

    // Check if already paid
    if (booking.payment_status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'This booking is already paid'
      });
    }

    // Generate unique payment ID
    const payment_id = `PAY-${uuidv4()}`;

    // Create payment record in database
    await db.query(`
      INSERT INTO payments (
        payment_id,
        booking_reference,
        user_id,
        amount,
        currency,
        gateway,
        status,
        ip_address,
        user_agent,
        initiated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
    `, [
      payment_id,
      booking_reference,
      user_id,
      booking.total_price,
      'BDT',
      'sslcommerz',
      'pending',
      req.ip || req.connection.remoteAddress,
      req.headers['user-agent']
    ]);

    // Prepare SSL Commerz payment data
    const data = {
      total_amount: parseFloat(booking.total_price),
      currency: 'BDT',
      tran_id: payment_id, // unique payment ID
      success_url: `${process.env.PAYMENT_SUCCESS_URL}`,
      fail_url: `${process.env.PAYMENT_FAIL_URL}`,
      cancel_url: `${process.env.PAYMENT_CANCEL_URL}`,
      ipn_url: `${process.env.PAYMENT_IPN_URL}`,
      shipping_method: 'NO',
      product_name: `Bus Ticket - ${booking.origin} to ${booking.destination}`,
      product_category: 'Travel',
      product_profile: 'travel-vertical',
      cus_name: booking.passenger_name,
      cus_email: booking.passenger_email || 'customer@busops.com',
      cus_add1: 'Dhaka',
      cus_add2: 'Bangladesh',
      cus_city: 'Dhaka',
      cus_state: 'Dhaka',
      cus_postcode: '1000',
      cus_country: 'Bangladesh',
      cus_phone: booking.passenger_phone,
      cus_fax: booking.passenger_phone,
      ship_name: booking.passenger_name,
      ship_add1: 'Dhaka',
      ship_add2: 'Bangladesh',
      ship_city: 'Dhaka',
      ship_state: 'Dhaka',
      ship_postcode: '1000',
      ship_country: 'Bangladesh',
      // Enable multiple payment methods (Bkash, Nagad, Cards, etc.)
      multi_card_name: 'bkash,nagad,visa,master,amex'
    };

    // Initialize payment with SSL Commerz
    const sslcz = new SSLCommerzPayment(store_id, store_passwd, is_live);
    const apiResponse = await sslcz.init(data);

    // Update payment record with gateway response
    if (apiResponse.status === 'SUCCESS') {
      await db.query(`
        UPDATE payments
        SET status = 'processing',
            gateway_transaction_id = $1,
            metadata = jsonb_build_object(
              'gateway_response', $2::jsonb
            )
        WHERE payment_id = $3
      `, [
        apiResponse.sessionkey,
        JSON.stringify(apiResponse),
        payment_id
      ]);

      res.json({
        success: true,
        message: 'Payment session initiated',
        payment_id,
        gateway_url: apiResponse.GatewayPageURL,
        session_key: apiResponse.sessionkey
      });
    } else {
      // Payment initiation failed
      await db.query(`
        UPDATE payments
        SET status = 'failed',
            error_message = $1,
            failed_at = CURRENT_TIMESTAMP
        WHERE payment_id = $2
      `, [
        apiResponse.failedreason || 'Payment initiation failed',
        payment_id
      ]);

      res.status(500).json({
        success: false,
        message: 'Failed to initiate payment',
        error: apiResponse.failedreason
      });
    }

  } catch (error) {
    console.error('Error initiating payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to initiate payment',
      error: error.message
    });
  }
});

// PAYMENT SUCCESS CALLBACK
app.post('/api/payment/success', async (req, res) => {
  try {
    const { tran_id, val_id, amount, card_type, store_amount, bank_tran_id, card_issuer, card_brand, card_no } = req.body;

    console.log('Payment success callback received:', { tran_id, val_id, amount });

    // Validate payment with SSL Commerz
    const sslcz = new SSLCommerzPayment(store_id, store_passwd, is_live);
    const validation = await sslcz.validate({ val_id });

    if (validation.status === 'VALID' || validation.status === 'VALIDATED') {
      // Get payment record
      const paymentResult = await db.query(`
        SELECT payment_id, booking_reference, user_id, amount
        FROM payments
        WHERE payment_id = $1
      `, [tran_id]);

      if (paymentResult.rows.length === 0) {
        console.error('Payment record not found for transaction:', tran_id);
        return res.redirect(`${process.env.FRONTEND_FAIL_URL}?error=payment_not_found`);
      }

      const payment = paymentResult.rows[0];

      // Update payment record
      await db.query(`
        UPDATE payments
        SET status = 'completed',
            gateway_transaction_id = $1,
            payment_method = $2,
            card_type = $3,
            card_last_four = $4,
            completed_at = CURRENT_TIMESTAMP,
            metadata = jsonb_build_object(
              'val_id', $5,
              'bank_tran_id', $6,
              'card_issuer', $7,
              'card_brand', $8,
              'store_amount', $9
            )
        WHERE payment_id = $10
      `, [
        val_id,
        card_type || 'unknown',
        card_brand || 'unknown',
        card_no ? card_no.slice(-4) : null,
        val_id,
        bank_tran_id,
        card_issuer,
        card_brand,
        store_amount,
        tran_id
      ]);

      // Update booking payment status
      await db.query(`
        UPDATE bookings
        SET payment_status = 'paid',
            payment_method = $1
        WHERE booking_reference = $2
      `, [card_type || 'online', payment.booking_reference]);

      console.log(`Payment completed successfully for booking: ${payment.booking_reference}`);

      // Redirect to success page
      res.redirect(`${process.env.FRONTEND_SUCCESS_URL}?reference=${payment.booking_reference}&payment_id=${tran_id}`);
    } else {
      // Validation failed
      console.error('Payment validation failed:', validation);

      await db.query(`
        UPDATE payments
        SET status = 'failed',
            error_message = 'Payment validation failed',
            failed_at = CURRENT_TIMESTAMP
        WHERE payment_id = $1
      `, [tran_id]);

      res.redirect(`${process.env.FRONTEND_FAIL_URL}?error=validation_failed`);
    }

  } catch (error) {
    console.error('Error processing payment success:', error);
    res.redirect(`${process.env.FRONTEND_FAIL_URL}?error=processing_error`);
  }
});

// PAYMENT FAIL CALLBACK
app.post('/api/payment/fail', async (req, res) => {
  try {
    const { tran_id, error } = req.body;

    console.log('Payment failed callback received:', { tran_id, error });

    // Update payment record
    await db.query(`
      UPDATE payments
      SET status = 'failed',
          error_message = $1,
          failed_at = CURRENT_TIMESTAMP
      WHERE payment_id = $2
    `, [error || 'Payment failed', tran_id]);

    // Redirect to failure page
    res.redirect(`${process.env.FRONTEND_FAIL_URL}?reference=${tran_id}&error=${encodeURIComponent(error || 'Payment failed')}`);

  } catch (error) {
    console.error('Error processing payment failure:', error);
    res.redirect(`${process.env.FRONTEND_FAIL_URL}?error=processing_error`);
  }
});

// PAYMENT CANCEL CALLBACK
app.post('/api/payment/cancel', async (req, res) => {
  try {
    const { tran_id } = req.body;

    console.log('Payment cancelled callback received:', { tran_id });

    // Update payment record
    await db.query(`
      UPDATE payments
      SET status = 'cancelled',
          error_message = 'Payment cancelled by user',
          failed_at = CURRENT_TIMESTAMP
      WHERE payment_id = $1
    `, [tran_id]);

    // Redirect to home page
    res.redirect(`${process.env.FRONTEND_URL}?cancelled=true`);

  } catch (error) {
    console.error('Error processing payment cancellation:', error);
    res.redirect(`${process.env.FRONTEND_URL}?error=processing_error`);
  }
});

// PAYMENT IPN (Instant Payment Notification) - Webhook
app.post('/api/payment/ipn', async (req, res) => {
  try {
    const { tran_id, val_id, amount, status } = req.body;

    console.log('IPN received:', { tran_id, val_id, amount, status });

    // Validate payment with SSL Commerz
    const sslcz = new SSLCommerzPayment(store_id, store_passwd, is_live);
    const validation = await sslcz.validate({ val_id });

    if (validation.status === 'VALID' || validation.status === 'VALIDATED') {
      // Update payment status based on IPN
      let paymentStatus = 'completed';
      if (status === 'FAILED') paymentStatus = 'failed';
      if (status === 'CANCELLED') paymentStatus = 'cancelled';

      await db.query(`
        UPDATE payments
        SET status = $1,
            updated_at = CURRENT_TIMESTAMP
        WHERE payment_id = $2
      `, [paymentStatus, tran_id]);

      console.log(`IPN processed: ${tran_id} - ${paymentStatus}`);
    }

    // Always return 200 OK to SSL Commerz
    res.sendStatus(200);

  } catch (error) {
    console.error('Error processing IPN:', error);
    res.sendStatus(200); // Still return 200 to prevent retries
  }
});

// GET PAYMENT STATUS - Check payment status
app.get('/api/payment/verify/:paymentId', authenticateToken, async (req, res) => {
  try {
    const { paymentId } = req.params;
    const user_id = req.user.id;

    const result = await db.query(`
      SELECT
        p.payment_id,
        p.booking_reference,
        p.amount,
        p.currency,
        p.gateway,
        p.gateway_transaction_id,
        p.status,
        p.payment_method,
        p.card_type,
        p.card_last_four,
        p.initiated_at,
        p.completed_at,
        p.failed_at,
        p.error_message,
        b.passenger_name,
        b.booking_status
      FROM payments p
      JOIN bookings b ON p.booking_reference = b.booking_reference
      WHERE p.payment_id = $1 AND p.user_id = $2
      LIMIT 1
    `, [paymentId, user_id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    res.json({
      success: true,
      payment: result.rows[0]
    });

  } catch (error) {
    console.error('Error verifying payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify payment',
      error: error.message
    });
  }
});

// GET USER'S PAYMENT HISTORY
app.get('/api/payments/my', authenticateToken, async (req, res) => {
  try {
    const user_id = req.user.id;

    const result = await db.query(`
      SELECT
        p.payment_id,
        p.booking_reference,
        p.amount,
        p.currency,
        p.gateway,
        p.status,
        p.payment_method,
        p.card_type,
        p.card_last_four,
        p.initiated_at,
        p.completed_at,
        b.passenger_name,
        r.origin,
        r.destination,
        t.departure_time
      FROM payments p
      JOIN bookings b ON p.booking_reference = b.booking_reference
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      WHERE p.user_id = $1
      ORDER BY p.initiated_at DESC
    `, [user_id]);

    res.json({
      success: true,
      count: result.rows.length,
      payments: result.rows
    });

  } catch (error) {
    console.error('Error fetching payment history:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch payment history',
      error: error.message
    });
  }
});

// ADMIN: Get All Payments
app.get('/api/admin/payments',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { status, date } = req.query;

      let query = `
        SELECT
          p.payment_id,
          p.booking_reference,
          p.user_id,
          p.amount,
          p.currency,
          p.gateway,
          p.gateway_transaction_id,
          p.status,
          p.payment_method,
          p.card_type,
          p.card_last_four,
          p.initiated_at,
          p.completed_at,
          p.failed_at,
          p.error_message,
          b.passenger_name,
          b.passenger_phone,
          u.email as user_email,
          r.origin,
          r.destination
        FROM payments p
        JOIN bookings b ON p.booking_reference = b.booking_reference
        JOIN users u ON p.user_id = u.id
        JOIN trips t ON b.trip_id = t.id
        JOIN routes r ON t.route_id = r.id
        WHERE p.operator_id = $1
      `;

      const values = [req.operatorId];
      let paramCount = 2;

      if (status) {
        query += ` AND p.status = $${paramCount++}`;
        values.push(status);
      }

      if (date) {
        query += ` AND DATE(p.initiated_at) = DATE($${paramCount++})`;
        values.push(date);
      }

      query += ` ORDER BY p.initiated_at DESC`;

      const result = await db.query(query, values);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching payments:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch payments',
      error: error.message
    });
  }
});

// ========================================
// OPERATOR MANAGEMENT - Day 10 Feature! (Multi-Tenancy)
// ========================================

// GET OPERATOR BY SUBDOMAIN - Public endpoint for frontend branding
app.get('/api/operators/by-subdomain/:subdomain', async (req, res) => {
  try {
    const { subdomain } = req.params;

    const result = await db.query(`
      SELECT
        id,
        company_name,
        subdomain,
        logo_url,
        primary_color,
        secondary_color,
        status,
        contact_email,
        contact_phone
      FROM operators
      WHERE subdomain = $1 AND status = 'active'
    `, [subdomain.toLowerCase()]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Operator not found or inactive'
      });
    }

    res.json({
      success: true,
      operator: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching operator by subdomain:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch operator details',
      error: error.message
    });
  }
});

// REGISTER NEW OPERATOR - Public endpoint for operator registration
app.post('/api/operators/register', async (req, res) => {
  const client = await db.connect();

  try {
    const {
      company_name,
      subdomain,
      admin_email,
      admin_password,
      admin_full_name,
      admin_phone,
      contact_email,
      contact_phone,
      address
    } = req.body;

    // Validate required fields
    if (!company_name || !subdomain || !admin_email || !admin_password || !admin_full_name) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
        required: ['company_name', 'subdomain', 'admin_email', 'admin_password', 'admin_full_name']
      });
    }

    // Validate subdomain format (alphanumeric and hyphens only)
    const subdomainRegex = /^[a-z0-9-]+$/;
    if (!subdomainRegex.test(subdomain.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Subdomain can only contain lowercase letters, numbers, and hyphens'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(admin_email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email format'
      });
    }

    // Validate password strength
    if (admin_password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }

    await client.query('BEGIN');

    // Check if subdomain already exists
    const subdomainCheck = await client.query(
      'SELECT id FROM operators WHERE subdomain = $1',
      [subdomain.toLowerCase()]
    );

    if (subdomainCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'This subdomain is already taken'
      });
    }

    // Check if admin email already exists
    const emailCheck = await client.query(
      'SELECT id FROM users WHERE email = $1',
      [admin_email.toLowerCase()]
    );

    if (emailCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'This email is already registered'
      });
    }

    // Create operator record (status = 'pending' for admin approval)
    const operatorResult = await client.query(`
      INSERT INTO operators (
        company_name,
        subdomain,
        contact_name,
        contact_email,
        contact_phone,
        address,
        status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
      RETURNING id, company_name, subdomain, status, created_at
    `, [
      company_name,
      subdomain.toLowerCase(),
      admin_full_name,  // Use admin's name as contact name
      contact_email || admin_email,
      contact_phone || admin_phone,
      address || null
    ]);

    const operator = operatorResult.rows[0];

    // Hash admin password
    const passwordHash = await bcrypt.hash(admin_password, 10);

    // Create admin user for this operator
    const userResult = await client.query(`
      INSERT INTO users (
        email,
        password_hash,
        full_name,
        phone,
        role_type,
        operator_id,
        is_active,
        is_verified
      ) VALUES ($1, $2, $3, $4, 'operator_admin', $5, false, false)
      RETURNING id, email, full_name, role_type, operator_id
    `, [
      admin_email.toLowerCase(),
      passwordHash,
      admin_full_name,
      admin_phone || null,
      operator.id
    ]);

    const adminUser = userResult.rows[0];

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Operator registration successful! Your account is pending approval by platform administrators.',
      operator: {
        id: operator.id,
        company_name: operator.company_name,
        subdomain: operator.subdomain,
        status: operator.status
      },
      admin: {
        email: adminUser.email,
        full_name: adminUser.full_name
      },
      next_steps: [
        'Wait for platform admin approval',
        'You will receive an email notification once approved',
        'After approval, you can login and start managing your bus operations'
      ]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error registering operator:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register operator',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// ADMIN: GET ALL OPERATORS - Platform admin endpoint
app.get('/api/admin/operators', authenticateToken, authenticateAdmin, async (req, res) => {
  try {
    const { status, search } = req.query;

    let query = `
      SELECT
        o.id,
        o.company_name,
        o.subdomain,
        o.status,
        o.contact_email,
        o.contact_phone,
        o.logo_url,
        o.primary_color,
        o.secondary_color,
        o.created_at,
        o.updated_at,
        (SELECT COUNT(*) FROM routes WHERE operator_id = o.id) as total_routes,
        (SELECT COUNT(*) FROM trips t JOIN routes r ON t.route_id = r.id WHERE r.operator_id = o.id) as total_trips,
        (SELECT COUNT(*) FROM bookings WHERE operator_id = o.id) as total_bookings,
        (SELECT COALESCE(SUM(total_price), 0) FROM bookings WHERE operator_id = o.id AND payment_status = 'paid') as total_revenue,
        (SELECT COUNT(*) FROM users WHERE operator_id = o.id) as total_users
      FROM operators o
      WHERE 1=1
    `;

    const values = [];
    let paramCount = 1;

    if (status) {
      query += ` AND o.status = $${paramCount++}`;
      values.push(status);
    }

    if (search) {
      query += ` AND (
        LOWER(o.company_name) LIKE LOWER($${paramCount}) OR
        LOWER(o.subdomain) LIKE LOWER($${paramCount}) OR
        LOWER(o.contact_email) LIKE LOWER($${paramCount})
      )`;
      values.push(`%${search}%`);
      paramCount++;
    }

    query += ` ORDER BY o.created_at DESC`;

    const result = await db.query(query, values);

    res.json({
      success: true,
      count: result.rows.length,
      operators: result.rows
    });
  } catch (error) {
    console.error('Error fetching operators:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch operators',
      error: error.message
    });
  }
});

// ADMIN: APPROVE/REJECT OPERATOR - Platform admin endpoint
app.put('/api/admin/operators/:id/approve', authenticateToken, authenticateAdmin, async (req, res) => {
  const client = await db.connect();

  try {
    const { id } = req.params;
    const { action } = req.body; // 'approve' or 'reject'

    // Validate action
    if (!action || !['approve', 'reject'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid action. Must be "approve" or "reject"'
      });
    }

    await client.query('BEGIN');

    // Get operator details
    const operatorResult = await client.query(`
      SELECT id, company_name, subdomain, status, contact_email
      FROM operators
      WHERE id = $1
      FOR UPDATE
    `, [id]);

    if (operatorResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'Operator not found'
      });
    }

    const operator = operatorResult.rows[0];

    if (operator.status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Operator is already ${operator.status}`
      });
    }

    const newStatus = action === 'approve' ? 'active' : 'rejected';

    // Update operator status
    await client.query(`
      UPDATE operators
      SET status = $1,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `, [newStatus, id]);

    // If approved, activate the operator admin user
    if (action === 'approve') {
      await client.query(`
        UPDATE users
        SET is_active = true,
            is_verified = true
        WHERE operator_id = $1 AND role_type = 'operator_admin'
      `, [id]);
    }

    await client.query('COMMIT');

    res.json({
      success: true,
      message: `Operator ${action === 'approve' ? 'approved' : 'rejected'} successfully`,
      operator: {
        id: operator.id,
        company_name: operator.company_name,
        subdomain: operator.subdomain,
        status: newStatus
      },
      note: action === 'approve'
        ? `Operator admin accounts have been activated. The operator can now login at ${operator.subdomain}.busops.app`
        : 'Operator registration has been rejected'
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error approving/rejecting operator:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process operator approval',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// ========================================
// AGENT PORTAL - Day 11 Feature! (Agent Network)
// ========================================

// AGENT REGISTRATION - Public endpoint for agent signup
app.post('/api/agents/register',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,  // Agents must register under an operator
  async (req, res) => {
    const client = await db.connect();

    try {
      const {
        full_name,
        email,
        password,
        phone,
        address,
        nid_number,
        business_name
      } = req.body;

      // Validate required fields
      if (!full_name || !email || !password || !phone) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields',
          required: ['full_name', 'email', 'password', 'phone']
        });
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid email format'
        });
      }

      // Validate password strength
      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters long'
        });
      }

      await client.query('BEGIN');

      // Check if email already exists
      const emailCheck = await client.query(
        'SELECT id FROM users WHERE email = $1',
        [email.toLowerCase()]
      );

      if (emailCheck.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false,
          message: 'Email already registered'
        });
      }

      // Hash password
      const passwordHash = await bcrypt.hash(password, 10);

      // Generate unique agent code
      const agentCodeResult = await client.query('SELECT generate_agent_code() as code');
      const agent_code = agentCodeResult.rows[0].code;

      // Create agent user (status = 'pending' for admin approval) under the operator
      const userResult = await client.query(`
        INSERT INTO users (
          email,
          password_hash,
          full_name,
          phone,
          role_type,
          operator_id,
          agent_code,
          agent_status,
          commission_rate,
          is_active,
          is_verified
        ) VALUES ($1, $2, $3, $4, 'agent', $5, $6, 'pending', 3.00, false, false)
        RETURNING id, email, full_name, phone, agent_code, agent_status, commission_rate, created_at
      `, [
        email.toLowerCase(),
        passwordHash,
        full_name,
        phone,
        req.operatorId,
        agent_code
      ]);

    const agent = userResult.rows[0];

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Agent registration successful! Your application is pending admin approval.',
      agent: {
        id: agent.id,
        email: agent.email,
        full_name: agent.full_name,
        phone: agent.phone,
        agent_code: agent.agent_code,
        status: agent.agent_status,
        commission_rate: agent.commission_rate
      },
      next_steps: [
        'Wait for admin approval',
        'You will receive an email once your account is activated',
        'After approval, you can login with your email and password',
        'Start earning commissions on every booking!'
      ]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error registering agent:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register agent',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// AGENT LOGIN - Login endpoint for agents
app.post('/api/agents/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    // Find agent by email
    const result = await db.query(`
      SELECT id, email, password_hash, full_name, phone, role_type,
             agent_code, agent_status, commission_rate, operator_id, is_active
      FROM users
      WHERE email = $1 AND role_type = 'agent'
    `, [email.toLowerCase()]);

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const agent = result.rows[0];

    // Check if agent is active
    if (!agent.is_active || agent.agent_status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your agent account is not active. Please contact admin for approval.',
        status: agent.agent_status
      });
    }

    // Verify password
    const passwordMatch = await bcrypt.compare(password, agent.password_hash);

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        id: agent.id,
        email: agent.email,
        role_type: agent.role_type,             // Using new role_type enum
        agent_code: agent.agent_code,
        agent_status: agent.agent_status,
        commission_rate: agent.commission_rate,
        operator_id: agent.operator_id || null
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      success: true,
      message: 'Agent login successful',
      token,
      agent: {
        id: agent.id,
        email: agent.email,
        full_name: agent.full_name,
        phone: agent.phone,
        agent_code: agent.agent_code,
        agent_status: agent.agent_status,
        commission_rate: agent.commission_rate
      }
    });

  } catch (error) {
    console.error('Error during agent login:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
      error: error.message
    });
  }
});

// AGENT DASHBOARD - Get agent stats and commission summary
app.get('/api/agents/dashboard',
  authenticateToken,
  tenantMiddleware.detectOperator,  // Optional: add operator context
  async (req, res) => {
    try {
      // Verify user is an agent
      if (req.user.role_type !== 'agent') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Agents only.'
        });
      }

      const agentId = req.user.id;

    // Get agent balance and stats from view
    const balanceResult = await db.query(`
      SELECT * FROM agent_balances WHERE agent_id = $1
    `, [agentId]);

    if (balanceResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Agent not found'
      });
    }

    const balance = balanceResult.rows[0];

    // Get recent bookings (last 10)
    const recentBookingsResult = await db.query(`
      SELECT
        b.booking_reference,
        b.passenger_name,
        b.total_price,
        b.booking_status,
        b.created_at as booked_at,
        r.origin,
        r.destination,
        t.departure_time,
        ac.commission_amount,
        ac.status as commission_status
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      LEFT JOIN agent_commissions ac ON b.id = ac.booking_id
      WHERE b.agent_id = $1
      ORDER BY b.created_at DESC
      LIMIT 10
    `, [agentId]);

    // Get today's stats
    const todayStatsResult = await db.query(`
      SELECT
        COUNT(*) as bookings_today,
        COALESCE(SUM(total_price), 0) as revenue_today,
        COALESCE(SUM(agent_commission_amount), 0) as commission_today
      FROM bookings
      WHERE agent_id = $1
        AND DATE(created_at) = CURRENT_DATE
        AND payment_status = 'paid'
    `, [agentId]);

    const todayStats = todayStatsResult.rows[0];

    // Get this month's stats
    const monthStatsResult = await db.query(`
      SELECT
        COUNT(*) as bookings_this_month,
        COALESCE(SUM(total_price), 0) as revenue_this_month,
        COALESCE(SUM(agent_commission_amount), 0) as commission_this_month
      FROM bookings
      WHERE agent_id = $1
        AND DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE)
        AND payment_status = 'paid'
    `, [agentId]);

    const monthStats = monthStatsResult.rows[0];

    res.json({
      success: true,
      dashboard: {
        balance: {
          current_balance: parseFloat(balance.current_balance),
          pending_commission: parseFloat(balance.pending_commission),
          approved_commission: parseFloat(balance.approved_commission),
          total_paid: parseFloat(balance.total_paid),
          commission_rate: parseFloat(balance.commission_rate)
        },
        stats: {
          total_bookings: parseInt(balance.total_bookings),
          pending_bookings: parseInt(balance.pending_bookings),
          bookings_today: parseInt(todayStats.bookings_today),
          bookings_this_month: parseInt(monthStats.bookings_this_month),
          revenue_today: parseFloat(todayStats.revenue_today),
          revenue_this_month: parseFloat(monthStats.revenue_this_month),
          commission_today: parseFloat(todayStats.commission_today),
          commission_this_month: parseFloat(monthStats.commission_this_month)
        },
        recent_bookings: recentBookingsResult.rows
      }
    });

  } catch (error) {
    console.error('Error fetching agent dashboard:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard data',
      error: error.message
    });
  }
});

// AGENT: CREATE BOOKING - Agents can book on behalf of passengers
app.post('/api/agents/bookings',
  authenticateToken,
  tenantMiddleware.detectOperator,  // Detect agent's operator
  tenantMiddleware.requireOperator,  // Ensure operator context exists
  async (req, res) => {
    const client = await db.connect();

    try {
      // Verify user is an agent
      if (req.user.role_type !== 'agent') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Agents only.'
        });
      }

      // Check if agent is active
      if (req.user.agent_status !== 'active') {
        return res.status(403).json({
          success: false,
          message: 'Your agent account is not active'
        });
      }

      const {
        trip_id,
        seat_ids,
        passenger_name,
        passenger_phone,
        passenger_email,
        payment_method = 'cash'
      } = req.body;

      // Validate required fields
      if (!trip_id || !seat_ids || !passenger_name || !passenger_phone) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields',
          required: ['trip_id', 'seat_ids', 'passenger_name', 'passenger_phone']
        });
      }

      if (!Array.isArray(seat_ids) || seat_ids.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'seat_ids must be a non-empty array'
        });
      }

      await client.query('BEGIN');

      // Check if trip exists and VALIDATE it belongs to agent's operator
      const tripResult = await client.query(`
        SELECT t.*, r.operator_id
        FROM trips t
        JOIN routes r ON t.route_id = r.id
        WHERE t.id = $1 AND r.operator_id = $2
      `, [trip_id, req.operatorId]);

      if (tripResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          message: 'Trip not found or you do not have permission to book this trip'
        });
      }

      const trip = tripResult.rows[0];
    const numSeats = seat_ids.length;
    const totalPrice = trip.price * numSeats;

    // Create bookings for each seat
    const crypto = require('crypto');
    const bookings = [];
    // Generate base reference - we'll add seat index for uniqueness
    // Format: BUS-{timestamp base36}-{random 3 hex}-{idx} = ~19 chars max
    const baseReference = `BUS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    for (let i = 0; i < seat_ids.length; i++) {
      const seat_id = seat_ids[i];
      // Make each booking reference unique by adding seat index
      const bookingReference = seat_ids.length === 1 ? baseReference : `${baseReference}-${i}`;

      const bookingResult = await client.query(`
        INSERT INTO bookings (
          booking_reference,
          trip_id,
          seat_id,
          passenger_name,
          passenger_phone,
          passenger_email,
          num_passengers,
          total_price,
          payment_status,
          payment_method,
          booking_status,
          user_id,
          operator_id,
          agent_id,
          agent_commission_amount
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *
      `, [
        bookingReference,
        trip_id,
        seat_id,
        passenger_name,
        passenger_phone,
        passenger_email || null,
        numSeats,
        totalPrice,
        payment_method === 'online' ? 'pending' : 'paid',
        payment_method || 'cash',
        'confirmed',
        req.user.id,  // Agent's user ID
        trip.operator_id,
        req.user.id,  // Agent ID
        0  // Will be calculated by trigger/function
      ]);

      bookings.push(bookingResult.rows[0]);

      // Note: Seat status is managed separately in the regular booking flow
      // Skipping seat update here to avoid schema conflicts
    }

    // Calculate commission for this booking
    await client.query(
      'SELECT calculate_agent_commission($1, $2, $3)',
      [bookings[0].id, req.user.id, totalPrice]
    );

    // Update trip available seats
    await client.query(`
      UPDATE trips
      SET available_seats = available_seats - $1
      WHERE id = $2
    `, [numSeats, trip_id]);

    await client.query('COMMIT');

    // Fetch the commission details
    const commissionResult = await client.query(`
      SELECT * FROM agent_commissions WHERE booking_id = $1
    `, [bookings[0].id]);

    const commission = commissionResult.rows[0];

    res.status(201).json({
      success: true,
      message: 'Booking created successfully',
      booking: {
        booking_reference: baseReference,
        trip_id,
        passenger_name,
        passenger_phone,
        num_seats: numSeats,
        total_price: totalPrice,
        payment_status: payment_method === 'online' ? 'pending' : 'paid',
        payment_method,
        booking_status: 'confirmed',
        agent_commission: {
          amount: parseFloat(commission.commission_amount),
          rate: parseFloat(commission.commission_rate),
          status: commission.status
        }
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating agent booking:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create booking',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// AGENT: GET MY BOOKINGS - List all bookings created by this agent
app.get('/api/agents/bookings',
  authenticateToken,
  tenantMiddleware.detectOperator,  // Optional: add operator context
  async (req, res) => {
    try {
      // Verify user is an agent
      if (req.user.role_type !== 'agent') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Agents only.'
        });
      }

    const { status, date, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT
        b.booking_reference,
        b.passenger_name,
        b.passenger_phone,
        b.total_price,
        b.payment_status,
        b.payment_method,
        b.booking_status,
        b.created_at as booked_at,
        r.origin,
        r.destination,
        t.departure_time,
        t.bus_type,
        ac.commission_amount,
        ac.commission_rate,
        ac.status as commission_status
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      LEFT JOIN agent_commissions ac ON b.id = ac.booking_id
      WHERE b.agent_id = $1
    `;

    const values = [req.user.id];
    let paramCount = 2;

    if (status) {
      query += ` AND b.booking_status = $${paramCount++}`;
      values.push(status);
    }

    if (date) {
      query += ` AND DATE(t.departure_time) = DATE($${paramCount++})`;
      values.push(date);
    }

    query += ` ORDER BY b.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    values.push(limit, offset);

    const result = await db.query(query, values);

    // Get total count
    const countResult = await db.query(
      'SELECT COUNT(*) FROM bookings WHERE agent_id = $1',
      [req.user.id]
    );

    res.json({
      success: true,
      count: result.rows.length,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      limit: parseInt(limit),
      bookings: result.rows
    });

  } catch (error) {
    console.error('Error fetching agent bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch bookings',
      error: error.message
    });
  }
});

// ADMIN: APPROVE AGENT - Activate agent account
app.put('/api/admin/agents/:id/approve',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    const client = await db.connect();

    try {
      const { id } = req.params;
      const { action, commission_rate } = req.body; // 'approve' or 'reject'

      if (!action || !['approve', 'reject'].includes(action)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid action. Must be "approve" or "reject"'
        });
      }

      await client.query('BEGIN');

      // Get agent details - filtered by operator
      const agentResult = await client.query(`
        SELECT id, email, full_name, agent_code, agent_status, operator_id
        FROM users
        WHERE id = $1 AND role_type = 'agent' AND operator_id = $2
        FOR UPDATE
      `, [id, req.operatorId]);

    if (agentResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'Agent not found'
      });
    }

    const agent = agentResult.rows[0];

    if (agent.agent_status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Agent is already ${agent.agent_status}`
      });
    }

    const newStatus = action === 'approve' ? 'active' : 'inactive';

    // Update agent status
    const updateQuery = action === 'approve' && commission_rate
      ? `UPDATE users
         SET agent_status = $1,
             is_active = $2,
             is_verified = $2,
             commission_rate = $3,
             approved_by = $4,
             approved_at = CURRENT_TIMESTAMP
         WHERE id = $5`
      : `UPDATE users
         SET agent_status = $1,
             is_active = $2,
             is_verified = $2,
             approved_by = $3,
             approved_at = CURRENT_TIMESTAMP
         WHERE id = $4`;

    const updateValues = action === 'approve' && commission_rate
      ? [newStatus, action === 'approve', commission_rate, req.user.id, id]
      : [newStatus, action === 'approve', req.user.id, id];

    await client.query(updateQuery, updateValues);

    await client.query('COMMIT');

    res.json({
      success: true,
      message: `Agent ${action === 'approve' ? 'approved' : 'rejected'} successfully`,
      agent: {
        id: agent.id,
        email: agent.email,
        full_name: agent.full_name,
        agent_code: agent.agent_code,
        status: newStatus
      },
      note: action === 'approve'
        ? `Agent can now login and start creating bookings. Commission rate: ${commission_rate || '3.00'}%`
        : 'Agent registration has been rejected'
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error approving agent:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process agent approval',
      error: error.message
    });
  } finally {
    client.release();
  }
});

// ADMIN: LIST ALL AGENTS
app.get('/api/admin/agents',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { status, search } = req.query;

      let query = `
        SELECT
          u.id,
          u.full_name,
          u.email,
          u.phone,
          u.agent_code,
          u.agent_status,
          u.commission_rate,
          u.created_at,
          ab.current_balance,
          ab.pending_commission,
          ab.total_paid,
          ab.total_bookings
        FROM users u
        LEFT JOIN agent_balances ab ON u.id = ab.agent_id
        WHERE u.role_type = 'agent' AND u.operator_id = $1
      `;

      const values = [req.operatorId];
      let paramCount = 2;

      if (status) {
        query += ` AND u.agent_status = $${paramCount++}`;
        values.push(status);
      }

      if (search) {
        query += ` AND (
          LOWER(u.full_name) LIKE LOWER($${paramCount}) OR
          LOWER(u.email) LIKE LOWER($${paramCount}) OR
          LOWER(u.agent_code) LIKE LOWER($${paramCount})
        )`;
        values.push(`%${search}%`);
        paramCount++;
      }

      query += ` ORDER BY u.created_at DESC`;

      const result = await db.query(query, values);

    res.json({
      success: true,
      count: result.rows.length,
      agents: result.rows
    });

  } catch (error) {
    console.error('Error fetching agents:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch agents',
      error: error.message
    });
  }
});

// ========================================
// OPERATOR SIGNUP & DEMO REQUESTS
// ========================================

// Operator Signup
app.post('/api/operators/signup', async (req, res) => {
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
    const emailCheck = await db.query(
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
    const client = await db.connect();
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
          full_name, email, password_hash, phone, role_type, operator_id
        ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [full_name, email, hashedPassword, phone, 'operator_admin', operatorId]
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

// Schedule a Demo
app.post('/api/demo/schedule', async (req, res) => {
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
    await db.query(`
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
    const result = await db.query(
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
app.get('/api/demo/requests', async (req, res) => {
  try {
    // Create demo_requests table if it doesn't exist
    await db.query(`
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

    const result = await db.query(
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

// ========================================
// FLEET MANAGEMENT - BUSES CRUD
// ========================================

// GET ALL BUSES for an operator
app.get('/api/admin/buses', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;
    const { status } = req.query;

    let query = `
      SELECT
        b.*,
        s.full_name as assigned_driver_name,
        r.origin || ' - ' || r.destination as assigned_route_name
      FROM buses b
      LEFT JOIN staff s ON b.assigned_driver_id = s.id
      LEFT JOIN routes r ON b.operator_id = r.operator_id
      WHERE b.operator_id = $1
    `;

    const params = [operatorId];

    if (status) {
      query += ` AND b.status = $2`;
      params.push(status);
    }

    query += ` ORDER BY b.created_at DESC`;

    const result = await db.query(query, params);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching buses:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch buses',
      error: error.message
    });
  }
});

// GET SINGLE BUS by ID
app.get('/api/admin/buses/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT
        b.*,
        s.full_name as assigned_driver_name,
        s.phone as driver_phone
      FROM buses b
      LEFT JOIN staff s ON b.assigned_driver_id = s.id
      WHERE b.id = $1 AND b.operator_id = $2
    `, [id, operatorId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bus not found'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching bus:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch bus details',
      error: error.message
    });
  }
});

// CREATE NEW BUS
app.post('/api/admin/buses', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;
    const {
      bus_number,
      registration_no,
      bus_type,
      total_seats,
      status,
      fitness_certificate,
      fitness_expiry_date,
      insurance_policy,
      insurance_expiry_date,
      route_permit,
      route_permit_expiry,
      last_service_date,
      next_service_due_date,
      current_odometer_km,
      assigned_driver_id
    } = req.body;

    const result = await db.query(`
      INSERT INTO buses (
        operator_id, bus_number, registration_no, bus_type, total_seats, status,
        fitness_certificate, fitness_expiry_date, insurance_policy, insurance_expiry_date,
        route_permit, route_permit_expiry, last_service_date, next_service_due_date,
        current_odometer_km, assigned_driver_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *
    `, [
      operatorId, bus_number, registration_no, bus_type, total_seats, status || 'active',
      fitness_certificate, fitness_expiry_date, insurance_policy, insurance_expiry_date,
      route_permit, route_permit_expiry, last_service_date, next_service_due_date,
      current_odometer_km || 0, assigned_driver_id
    ]);

    res.status(201).json({
      success: true,
      message: 'Bus added successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error creating bus:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create bus',
      error: error.message
    });
  }
});

// UPDATE BUS
app.put('/api/admin/buses/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.operatorId;
    const {
      bus_number,
      registration_no,
      bus_type,
      total_seats,
      status,
      fitness_certificate,
      fitness_expiry_date,
      insurance_policy,
      insurance_expiry_date,
      route_permit,
      route_permit_expiry,
      last_service_date,
      next_service_due_date,
      current_odometer_km,
      assigned_driver_id
    } = req.body;

    const result = await db.query(`
      UPDATE buses SET
        bus_number = $1,
        registration_no = $2,
        bus_type = $3,
        total_seats = $4,
        status = $5,
        fitness_certificate = $6,
        fitness_expiry_date = $7,
        insurance_policy = $8,
        insurance_expiry_date = $9,
        route_permit = $10,
        route_permit_expiry = $11,
        last_service_date = $12,
        next_service_due_date = $13,
        current_odometer_km = $14,
        assigned_driver_id = $15,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $16 AND operator_id = $17
      RETURNING *
    `, [
      bus_number, registration_no, bus_type, total_seats, status,
      fitness_certificate, fitness_expiry_date, insurance_policy, insurance_expiry_date,
      route_permit, route_permit_expiry, last_service_date, next_service_due_date,
      current_odometer_km, assigned_driver_id, id, operatorId
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bus not found'
      });
    }

    res.json({
      success: true,
      message: 'Bus updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating bus:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update bus',
      error: error.message
    });
  }
});

// DELETE BUS
app.delete('/api/admin/buses/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.operatorId;

    const result = await db.query(
      'DELETE FROM buses WHERE id = $1 AND operator_id = $2 RETURNING *',
      [id, operatorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bus not found'
      });
    }

    res.json({
      success: true,
      message: 'Bus deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting bus:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete bus',
      error: error.message
    });
  }
});

// GET FLEET STATUS SUMMARY
app.get('/api/admin/fleet/summary', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT * FROM fleet_status_summary WHERE operator_id = $1
    `, [operatorId]);

    res.json({
      success: true,
      data: result.rows[0] || {
        active_buses: 0,
        in_maintenance: 0,
        inactive: 0,
        total_buses: 0,
        expiring_fitness_soon: 0,
        expiring_insurance_soon: 0
      }
    });

  } catch (error) {
    console.error('Error fetching fleet summary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch fleet summary',
      error: error.message
    });
  }
});

// ========================================
// STAFF MANAGEMENT - STAFF CRUD
// ========================================

// GET ALL STAFF for an operator
app.get('/api/admin/staff', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;
    const { staff_type, employment_status } = req.query;

    let query = `
      SELECT * FROM staff
      WHERE operator_id = $1 AND is_active = true
    `;

    const params = [operatorId];
    let paramCount = 2;

    if (staff_type) {
      query += ` AND staff_type = $${paramCount++}`;
      params.push(staff_type);
    }

    if (employment_status) {
      query += ` AND employment_status = $${paramCount++}`;
      params.push(employment_status);
    }

    query += ` ORDER BY created_at DESC`;

    const result = await db.query(query, params);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch staff',
      error: error.message
    });
  }
});

// GET SINGLE STAFF by ID
app.get('/api/admin/staff/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT * FROM staff
      WHERE id = $1 AND operator_id = $2 AND is_active = true
    `, [id, operatorId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch staff details',
      error: error.message
    });
  }
});

// CREATE NEW STAFF
app.post('/api/admin/staff', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;
    const {
      full_name,
      phone,
      email,
      address,
      date_of_birth,
      staff_type,
      employee_id,
      joining_date,
      salary_amount,
      salary_type,
      driving_license_number,
      license_expiry_date,
      nid_number,
      emergency_contact_name,
      emergency_contact_phone
    } = req.body;

    const result = await db.query(`
      INSERT INTO staff (
        operator_id, full_name, phone, email, address, date_of_birth,
        staff_type, employee_id, joining_date, salary_amount, salary_type,
        driving_license_number, license_expiry_date, nid_number,
        emergency_contact_name, emergency_contact_phone
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *
    `, [
      operatorId, full_name, phone, email, address, date_of_birth,
      staff_type, employee_id, joining_date, salary_amount, salary_type || 'monthly',
      driving_license_number, license_expiry_date, nid_number,
      emergency_contact_name, emergency_contact_phone
    ]);

    res.status(201).json({
      success: true,
      message: 'Staff member added successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error creating staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create staff member',
      error: error.message
    });
  }
});

// UPDATE STAFF
app.put('/api/admin/staff/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.operatorId;
    const {
      full_name,
      phone,
      email,
      address,
      date_of_birth,
      staff_type,
      employment_status,
      availability_status,
      salary_amount,
      salary_type,
      driving_license_number,
      license_expiry_date,
      nid_number,
      emergency_contact_name,
      emergency_contact_phone,
      notes
    } = req.body;

    const result = await db.query(`
      UPDATE staff SET
        full_name = $1,
        phone = $2,
        email = $3,
        address = $4,
        date_of_birth = $5,
        staff_type = $6,
        employment_status = $7,
        availability_status = $8,
        salary_amount = $9,
        salary_type = $10,
        driving_license_number = $11,
        license_expiry_date = $12,
        nid_number = $13,
        emergency_contact_name = $14,
        emergency_contact_phone = $15,
        notes = $16,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $17 AND operator_id = $18 AND is_active = true
      RETURNING *
    `, [
      full_name, phone, email, address, date_of_birth, staff_type,
      employment_status, availability_status, salary_amount, salary_type,
      driving_license_number, license_expiry_date, nid_number,
      emergency_contact_name, emergency_contact_phone, notes,
      id, operatorId
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found'
      });
    }

    res.json({
      success: true,
      message: 'Staff member updated successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update staff member',
      error: error.message
    });
  }
});

// DELETE STAFF (soft delete)
app.delete('/api/admin/staff/:id', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.operatorId;

    const result = await db.query(
      'UPDATE staff SET is_active = false, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND operator_id = $2 RETURNING *',
      [id, operatorId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Staff member not found'
      });
    }

    res.json({
      success: true,
      message: 'Staff member removed successfully'
    });

  } catch (error) {
    console.error('Error deleting staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to remove staff member',
      error: error.message
    });
  }
});

// GET STAFF AVAILABILITY SUMMARY
app.get('/api/admin/staff/availability/summary', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT * FROM staff_availability_summary WHERE operator_id = $1
    `, [operatorId]);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching staff availability:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch staff availability',
      error: error.message
    });
  }
});

// GET AVAILABLE DRIVERS (for assignment)
app.get('/api/admin/staff/drivers/available', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT id, full_name, phone, employee_id
      FROM staff
      WHERE operator_id = $1
        AND staff_type = 'driver'
        AND employment_status = 'active'
        AND availability_status = 'available'
        AND is_active = true
      ORDER BY full_name ASC
    `, [operatorId]);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching available drivers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch available drivers',
      error: error.message
    });
  }
});

// GET AVAILABLE CONDUCTORS (for assignment)
app.get('/api/admin/staff/conductors/available', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT id, full_name, phone, employee_id
      FROM staff
      WHERE operator_id = $1
        AND staff_type = 'conductor'
        AND employment_status = 'active'
        AND availability_status = 'available'
        AND is_active = true
      ORDER BY full_name ASC
    `, [operatorId]);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching available conductors:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch available conductors',
      error: error.message
    });
  }
});

// ========================================
// DUTY ROSTER MANAGEMENT
// ========================================

// GET DUTY ROSTER for a trip
app.get('/api/admin/roster/trip/:tripId', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { tripId } = req.params;
    const operatorId = req.operatorId;

    const result = await db.query(`
      SELECT
        dr.*,
        d.full_name as driver_name,
        d.phone as driver_phone,
        c.full_name as conductor_name,
        c.phone as conductor_phone
      FROM duty_roster dr
      LEFT JOIN staff d ON dr.driver_id = d.id
      LEFT JOIN staff c ON dr.conductor_id = c.id
      WHERE dr.trip_id = $1 AND dr.operator_id = $2
    `, [tripId, operatorId]);

    res.json({
      success: true,
      data: result.rows[0] || null
    });

  } catch (error) {
    console.error('Error fetching roster:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch roster',
      error: error.message
    });
  }
});

// ASSIGN STAFF TO TRIP
app.post('/api/admin/roster', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const operatorId = req.operatorId;
    const { trip_id, driver_id, conductor_id } = req.body;

    const result = await db.query(`
      INSERT INTO duty_roster (operator_id, trip_id, driver_id, conductor_id, assigned_by_user_id)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (trip_id) DO UPDATE SET
        driver_id = $3,
        conductor_id = $4,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `, [operatorId, trip_id, driver_id, conductor_id, req.user.id]);

    res.json({
      success: true,
      message: 'Staff assigned to trip successfully',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error assigning staff:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to assign staff to trip',
      error: error.message
    });
  }
});

// ========================================
// REPORTS & EXPORT
// ========================================

// Generate Bookings Report (PDF)
app.get('/api/admin/reports/bookings/pdf', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    // Build query
    let query = `
      SELECT
        b.booking_reference,
        b.passenger_name,
        b.passenger_phone,
        b.total_price,
        b.payment_status,
        b.payment_method,
        b.booked_at,
        t.departure_time,
        r.origin,
        r.destination,
        COUNT(bs.id) as seat_count,
        COALESCE(a.full_name, 'Direct') as booked_by
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      LEFT JOIN booking_seats bs ON b.id = bs.booking_id
      LEFT JOIN agents a ON b.agent_id = a.id
      WHERE b.operator_id = $1
    `;
    const values = [req.operatorId];

    if (start_date) {
      query += ` AND b.booked_at >= $${values.length + 1}`;
      values.push(start_date);
    }
    if (end_date) {
      query += ` AND b.booked_at <= $${values.length + 1}`;
      values.push(end_date);
    }

    query += ` GROUP BY b.id, t.id, r.id, a.id ORDER BY b.booked_at DESC`;

    const result = await db.query(query, values);

    // Create PDF
    const doc = new PDFDocument({ margin: 50 });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=bookings-report-${Date.now()}.pdf`);

    // Pipe to response
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('Bookings Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    if (start_date || end_date) {
      doc.text(`Period: ${start_date || 'Beginning'} to ${end_date || 'Now'}`, { align: 'center' });
    }
    doc.moveDown(2);

    // Summary
    const totalBookings = result.rows.length;
    const totalRevenue = result.rows.reduce((sum, row) => sum + parseFloat(row.total_price), 0);
    const paidBookings = result.rows.filter(row => row.payment_status === 'paid').length;

    doc.fontSize(12).text(`Total Bookings: ${totalBookings}`, { continued: true });
    doc.text(`    Paid: ${paidBookings}    Pending: ${totalBookings - paidBookings}`);
    doc.text(`Total Revenue: ৳${totalRevenue.toFixed(2)}`);
    doc.moveDown(2);

    // Table Header
    doc.fontSize(9);
    const tableTop = doc.y;
    const col1 = 50, col2 = 120, col3 = 200, col4 = 280, col5 = 350, col6 = 420, col7 = 480;

    doc.text('Ref', col1, tableTop, { width: 60 });
    doc.text('Passenger', col2, tableTop, { width: 70 });
    doc.text('Route', col3, tableTop, { width: 70 });
    doc.text('Date', col4, tableTop, { width: 60 });
    doc.text('Seats', col5, tableTop, { width: 40 });
    doc.text('Amount', col6, tableTop, { width: 50 });
    doc.text('Status', col7, tableTop, { width: 60 });

    doc.moveTo(col1, tableTop + 15).lineTo(540, tableTop + 15).stroke();

    // Table Rows
    let y = tableTop + 20;
    result.rows.forEach((booking, index) => {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }

      doc.text(booking.booking_reference, col1, y, { width: 60, height: 20 });
      doc.text(booking.passenger_name, col2, y, { width: 70, height: 20 });
      doc.text(`${booking.origin.substring(0, 3)}-${booking.destination.substring(0, 3)}`, col3, y, { width: 70, height: 20 });
      doc.text(new Date(booking.booked_at).toLocaleDateString(), col4, y, { width: 60, height: 20 });
      doc.text(booking.seat_count, col5, y, { width: 40, height: 20 });
      doc.text(`৳${parseFloat(booking.total_price).toFixed(0)}`, col6, y, { width: 50, height: 20 });
      doc.text(booking.payment_status, col7, y, { width: 60, height: 20 });

      y += 25;
    });

    doc.end();
  } catch (error) {
    console.error('Error generating bookings PDF:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate PDF report'
    });
  }
});

// Export Bookings to CSV
app.get('/api/admin/reports/bookings/csv', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    let query = `
      SELECT
        b.booking_reference,
        b.passenger_name,
        b.passenger_phone,
        b.passenger_email,
        b.total_price,
        b.payment_status,
        b.payment_method,
        b.booked_at,
        t.departure_time,
        r.origin,
        r.destination,
        COUNT(bs.id) as seat_count,
        COALESCE(a.full_name, 'Direct') as booked_by,
        COALESCE(a.agent_code, '-') as agent_code
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      LEFT JOIN booking_seats bs ON b.id = bs.booking_id
      LEFT JOIN agents a ON b.agent_id = a.id
      WHERE b.operator_id = $1
    `;
    const values = [req.operatorId];

    if (start_date) {
      query += ` AND b.booked_at >= $${values.length + 1}`;
      values.push(start_date);
    }
    if (end_date) {
      query += ` AND b.booked_at <= $${values.length + 1}`;
      values.push(end_date);
    }

    query += ` GROUP BY b.id, t.id, r.id, a.id ORDER BY b.booked_at DESC`;

    const result = await db.query(query, values);

    // Format data for CSV
    const csvData = result.rows.map(row => ({
      'Booking Reference': row.booking_reference,
      'Passenger Name': row.passenger_name,
      'Phone': row.passenger_phone,
      'Email': row.passenger_email || 'N/A',
      'Origin': row.origin,
      'Destination': row.destination,
      'Departure Time': new Date(row.departure_time).toLocaleString(),
      'Seats': row.seat_count,
      'Total Price': row.total_price,
      'Payment Status': row.payment_status,
      'Payment Method': row.payment_method || 'N/A',
      'Booked By': row.booked_by,
      'Agent Code': row.agent_code,
      'Booked At': new Date(row.booked_at).toLocaleString()
    }));

    const parser = new Parser();
    const csv = parser.parse(csvData);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=bookings-${Date.now()}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting bookings CSV:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export CSV'
    });
  }
});

// Generate Revenue Report (PDF)
app.get('/api/admin/reports/revenue/pdf', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    // Get revenue by route
    let query = `
      SELECT
        r.origin,
        r.destination,
        COUNT(DISTINCT b.booking_reference) as booking_count,
        SUM(b.total_price) as total_revenue,
        AVG(b.total_price) as avg_booking_value
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      WHERE b.operator_id = $1 AND b.payment_status = 'paid'
    `;
    const values = [req.operatorId];

    if (start_date) {
      query += ` AND b.booked_at >= $${values.length + 1}`;
      values.push(start_date);
    }
    if (end_date) {
      query += ` AND b.booked_at <= $${values.length + 1}`;
      values.push(end_date);
    }

    query += ` GROUP BY r.id ORDER BY total_revenue DESC`;

    const result = await db.query(query, values);

    // Create PDF
    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=revenue-report-${Date.now()}.pdf`);
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('Revenue Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    if (start_date || end_date) {
      doc.text(`Period: ${start_date || 'Beginning'} to ${end_date || 'Now'}`, { align: 'center' });
    }
    doc.moveDown(2);

    // Summary
    const totalRevenue = result.rows.reduce((sum, row) => sum + parseFloat(row.total_revenue), 0);
    const totalBookings = result.rows.reduce((sum, row) => sum + parseInt(row.booking_count), 0);

    doc.fontSize(14).text(`Total Revenue: ৳${totalRevenue.toFixed(2)}`, { bold: true });
    doc.fontSize(12).text(`Total Bookings: ${totalBookings}`);
    doc.text(`Average Booking Value: ৳${totalBookings > 0 ? (totalRevenue / totalBookings).toFixed(2) : 0}`);
    doc.moveDown(2);

    // Table
    doc.fontSize(12).text('Revenue by Route', { underline: true });
    doc.moveDown();

    const tableTop = doc.y;
    const col1 = 50, col2 = 200, col3 = 320, col4 = 420;

    doc.fontSize(9);
    doc.text('Route', col1, tableTop, { width: 140 });
    doc.text('Bookings', col2, tableTop, { width: 100 });
    doc.text('Revenue', col3, tableTop, { width: 80 });
    doc.text('Avg Value', col4, tableTop, { width: 80 });

    doc.moveTo(col1, tableTop + 15).lineTo(540, tableTop + 15).stroke();

    let y = tableTop + 20;
    result.rows.forEach((row, index) => {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }

      doc.text(`${row.origin} → ${row.destination}`, col1, y, { width: 140 });
      doc.text(row.booking_count, col2, y, { width: 100 });
      doc.text(`৳${parseFloat(row.total_revenue).toFixed(2)}`, col3, y, { width: 80 });
      doc.text(`৳${parseFloat(row.avg_booking_value).toFixed(2)}`, col4, y, { width: 80 });

      y += 20;
    });

    doc.end();
  } catch (error) {
    console.error('Error generating revenue PDF:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate PDF report'
    });
  }
});

// Export Revenue to CSV
app.get('/api/admin/reports/revenue/csv', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    let query = `
      SELECT
        r.origin,
        r.destination,
        COUNT(DISTINCT b.booking_reference) as booking_count,
        SUM(b.total_price) as total_revenue,
        AVG(b.total_price) as avg_booking_value,
        MIN(b.booked_at) as first_booking,
        MAX(b.booked_at) as last_booking
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      WHERE b.operator_id = $1 AND b.payment_status = 'paid'
    `;
    const values = [req.operatorId];

    if (start_date) {
      query += ` AND b.booked_at >= $${values.length + 1}`;
      values.push(start_date);
    }
    if (end_date) {
      query += ` AND b.booked_at <= $${values.length + 1}`;
      values.push(end_date);
    }

    query += ` GROUP BY r.id ORDER BY total_revenue DESC`;

    const result = await db.query(query, values);

    const csvData = result.rows.map(row => ({
      'Route': `${row.origin} → ${row.destination}`,
      'Total Bookings': row.booking_count,
      'Total Revenue': parseFloat(row.total_revenue).toFixed(2),
      'Average Booking Value': parseFloat(row.avg_booking_value).toFixed(2),
      'First Booking': new Date(row.first_booking).toLocaleDateString(),
      'Last Booking': new Date(row.last_booking).toLocaleDateString()
    }));

    const parser = new Parser();
    const csv = parser.parse(csvData);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=revenue-${Date.now()}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting revenue CSV:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export CSV'
    });
  }
});

// Generate Fleet Report (PDF)
app.get('/api/admin/reports/fleet/pdf', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        bus_number,
        registration_no,
        bus_type,
        total_seats,
        status,
        fitness_expiry_date,
        insurance_expiry_date,
        last_service_date,
        current_odometer_km
      FROM buses
      WHERE operator_id = $1
      ORDER BY bus_number
    `, [req.operatorId]);

    const doc = new PDFDocument({ margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=fleet-report-${Date.now()}.pdf`);
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('Fleet Report', { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, { align: 'center' });
    doc.moveDown(2);

    // Summary
    const totalBuses = result.rows.length;
    const activeBuses = result.rows.filter(b => b.status === 'active').length;
    const maintenanceBuses = result.rows.filter(b => b.status === 'maintenance').length;

    doc.fontSize(12).text(`Total Buses: ${totalBuses}`);
    doc.text(`Active: ${activeBuses}    In Maintenance: ${maintenanceBuses}    Inactive: ${totalBuses - activeBuses - maintenanceBuses}`);
    doc.moveDown(2);

    // Table
    const tableTop = doc.y;
    const col1 = 50, col2 = 110, col3 = 210, col4 = 280, col5 = 340, col6 = 410, col7 = 480;

    doc.fontSize(8);
    doc.text('Bus #', col1, tableTop, { width: 50 });
    doc.text('Registration', col2, tableTop, { width: 90 });
    doc.text('Type', col3, tableTop, { width: 60 });
    doc.text('Seats', col4, tableTop, { width: 50 });
    doc.text('Status', col5, tableTop, { width: 60 });
    doc.text('Fitness', col6, tableTop, { width: 60 });
    doc.text('Insurance', col7, tableTop, { width: 60 });

    doc.moveTo(col1, tableTop + 12).lineTo(540, tableTop + 12).stroke();

    let y = tableTop + 15;
    result.rows.forEach((bus) => {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }

      doc.text(bus.bus_number, col1, y, { width: 50 });
      doc.text(bus.registration_no, col2, y, { width: 90 });
      doc.text(bus.bus_type, col3, y, { width: 60 });
      doc.text(bus.total_seats, col4, y, { width: 50 });
      doc.text(bus.status, col5, y, { width: 60 });
      doc.text(bus.fitness_expiry_date ? new Date(bus.fitness_expiry_date).toLocaleDateString() : 'N/A', col6, y, { width: 60 });
      doc.text(bus.insurance_expiry_date ? new Date(bus.insurance_expiry_date).toLocaleDateString() : 'N/A', col7, y, { width: 60 });

      y += 18;
    });

    doc.end();
  } catch (error) {
    console.error('Error generating fleet PDF:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate PDF report'
    });
  }
});

// Export Fleet to CSV
app.get('/api/admin/reports/fleet/csv', authenticate, tenantMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        bus_number,
        registration_no,
        bus_type,
        total_seats,
        status,
        fitness_certificate,
        fitness_expiry_date,
        insurance_policy,
        insurance_expiry_date,
        route_permit,
        route_permit_expiry,
        last_service_date,
        next_service_due_date,
        current_odometer_km,
        created_at
      FROM buses
      WHERE operator_id = $1
      ORDER BY bus_number
    `, [req.operatorId]);

    const csvData = result.rows.map(row => ({
      'Bus Number': row.bus_number,
      'Registration No': row.registration_no,
      'Type': row.bus_type,
      'Seats': row.total_seats,
      'Status': row.status,
      'Fitness Certificate': row.fitness_certificate || 'N/A',
      'Fitness Expiry': row.fitness_expiry_date ? new Date(row.fitness_expiry_date).toLocaleDateString() : 'N/A',
      'Insurance Policy': row.insurance_policy || 'N/A',
      'Insurance Expiry': row.insurance_expiry_date ? new Date(row.insurance_expiry_date).toLocaleDateString() : 'N/A',
      'Route Permit': row.route_permit || 'N/A',
      'Permit Expiry': row.route_permit_expiry ? new Date(row.route_permit_expiry).toLocaleDateString() : 'N/A',
      'Last Service': row.last_service_date ? new Date(row.last_service_date).toLocaleDateString() : 'N/A',
      'Next Service Due': row.next_service_due_date ? new Date(row.next_service_due_date).toLocaleDateString() : 'N/A',
      'Odometer (km)': row.current_odometer_km || 0,
      'Added On': new Date(row.created_at).toLocaleDateString()
    }));

    const parser = new Parser();
    const csv = parser.parse(csvData);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=fleet-${Date.now()}.csv`);
    res.send(csv);
  } catch (error) {
    console.error('Error exporting fleet CSV:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export CSV'
    });
  }
});

// ========================================
// ERROR HANDLING
// ========================================

// 404 Handler - Route not found
app.use((req, res, next) => {
  logger.warn('Route not found', { method: req.method, url: req.url });
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.url
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  // Log the error
  logger.error('Server error', {
    error: err.message,
    stack: err.stack,
    method: req.method,
    url: req.url,
    ip: req.ip
  });

  // Send error response
  res.status(err.status || 500).json({
    success: false,
    message: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ========================================
// START SERVER
// ========================================

app.listen(PORT, () => {
  console.log('\n🚀 ========================================');
  console.log(`✅ BusOps Backend Server running!`);
  console.log(`📍 URL: http://localhost:${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV}`);
  console.log('========================================\n');
  console.log('Available endpoints:');
  console.log(`  - GET http://localhost:${PORT}/`);
  console.log(`  - GET http://localhost:${PORT}/api/test-db`);
  console.log(`  - GET http://localhost:${PORT}/api/hello`);
  console.log('\n💡 Press Ctrl+C to stop the server\n');
});
