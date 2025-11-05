# Tenant Middleware Integration Guide
**How to Update server.js for Multi-Tenancy**

## Overview
This guide shows how to integrate tenant middleware into existing routes to enforce operator isolation.

---

## Step 1: Apply Middleware to Routes

### Before (Current - INSECURE):
```javascript
// GET /api/routes - Returns ALL routes from ALL operators
app.get('/api/routes', async (req, res) => {
  const result = await db.query(`
    SELECT * FROM routes WHERE is_active = true
  `);
  res.json({ routes: result.rows });
});
```

### After (Multi-Tenant - SECURE):
```javascript
// Import tenant middleware at top of file
const tenantMiddleware = require('./middleware/tenant');

// GET /api/routes - Returns only THIS operator's routes
app.get('/api/routes',
  tenantMiddleware.detectOperator,           // Auto-detect operator from subdomain/header
  tenantMiddleware.requireOperator,          // Require operator context
  async (req, res) => {
    const result = await db.query(`
      SELECT * FROM routes
      WHERE is_active = true AND operator_id = $1
      ORDER BY origin, destination
    `, [req.operatorId]);  // req.operatorId set by middleware

    res.json({ routes: result.rows });
});
```

---

## Step 2: Update CREATE Operations

### Before (Current - NO OPERATOR_ID):
```javascript
app.post('/api/routes', async (req, res) => {
  const { origin, destination, distance_km, duration_hours, base_price, stops } = req.body;

  const result = await db.query(`
    INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, stops)
    VALUES ($1, $2, $3, $4, $5, $6::jsonb)
    RETURNING *
  `, [origin, destination, distance_km, duration_hours, base_price, JSON.stringify(stops || [])]);

  res.json({ route: result.rows[0] });
});
```

### After (Multi-Tenant - WITH OPERATOR_ID):
```javascript
app.post('/api/routes',
  authenticateToken,                         // Require login
  authenticateAdmin,                         // Require admin role
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,    // Verify user belongs to operator
  async (req, res) => {
    const { origin, destination, distance_km, duration_hours, base_price, stops } = req.body;

    const result = await db.query(`
      INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, stops, operator_id)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
      RETURNING *
    `, [origin, destination, distance_km, duration_hours, base_price, JSON.stringify(stops || []), req.operatorId]);

    res.json({ route: result.rows[0] });
});
```

---

## Step 3: Complete Route Examples

### Routes API (Complete)
```javascript
const tenantMiddleware = require('./middleware/tenant');

// LIST - Public (all operators) or filtered by operator
app.get('/api/routes',
  tenantMiddleware.detectOperator,  // Optional detection
  async (req, res) => {
    try {
      let query = 'SELECT * FROM routes WHERE is_active = true';
      let params = [];

      // If operator context exists, filter by it
      if (req.operatorId) {
        query += ' AND operator_id = $1';
        params.push(req.operatorId);
      }

      query += ' ORDER BY origin, destination';

      const result = await db.query(query, params);
      res.json({
        success: true,
        count: result.rows.length,
        routes: result.rows
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to fetch routes',
        error: error.message
      });
    }
});

// GET ONE - Require operator ownership
app.get('/api/routes/:id',
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    try {
      const result = await db.query(`
        SELECT * FROM routes
        WHERE id = $1 AND operator_id = $2
      `, [req.params.id, req.operatorId]);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Route not found or access denied'
        });
      }

      res.json({
        success: true,
        route: result.rows[0]
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to fetch route',
        error: error.message
      });
    }
});

// CREATE - Require admin + operator ownership
app.post('/api/routes',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { origin, destination, distance_km, duration_hours, base_price, stops } = req.body;

      // Validation
      if (!origin || !destination || !distance_km || !duration_hours || !base_price) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields'
        });
      }

      const result = await db.query(`
        INSERT INTO routes (origin, destination, distance_km, duration_hours, base_price, stops, operator_id)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
        RETURNING *
      `, [origin, destination, distance_km, duration_hours, base_price, JSON.stringify(stops || []), req.operatorId]);

      res.status(201).json({
        success: true,
        message: 'Route created successfully',
        route: result.rows[0]
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to create route',
        error: error.message
      });
    }
});

// UPDATE - Require admin + operator ownership
app.put('/api/routes/:id',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { origin, destination, distance_km, duration_hours, base_price, stops, is_active } = req.body;

      // Verify route belongs to operator
      const checkResult = await db.query(`
        SELECT id FROM routes WHERE id = $1 AND operator_id = $2
      `, [id, req.operatorId]);

      if (checkResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Route not found or access denied'
        });
      }

      // Build dynamic UPDATE query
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

      if (updates.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No fields to update'
        });
      }

      updates.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(id, req.operatorId);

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
      res.status(500).json({
        success: false,
        message: 'Failed to update route',
        error: error.message
      });
    }
});

// DELETE - Require admin + operator ownership
app.delete('/api/routes/:id',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { id } = req.params;

      // Soft delete - set is_active to false
      const result = await db.query(`
        UPDATE routes
        SET is_active = false, updated_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND operator_id = $2
        RETURNING id
      `, [id, req.operatorId]);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Route not found or access denied'
        });
      }

      res.json({
        success: true,
        message: 'Route deleted successfully'
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to delete route',
        error: error.message
      });
    }
});
```

---

## Step 4: Trips API (Similar Pattern)

```javascript
// Search trips - Allow cross-operator search for passengers
app.get('/api/trips/search',
  tenantMiddleware.detectOperator,  // Optional
  async (req, res) => {
    try {
      const { origin, destination, date, operator_id } = req.query;

      let query = `
        SELECT t.*, r.origin, r.destination, r.distance_km
        FROM trips t
        JOIN routes r ON t.route_id = r.id
        WHERE t.departure_time::date = $1
      `;
      const params = [date || new Date().toISOString().split('T')[0]];
      let paramCount = 2;

      if (origin) {
        query += ` AND r.origin ILIKE $${paramCount++}`;
        params.push(`%${origin}%`);
      }

      if (destination) {
        query += ` AND r.destination ILIKE $${paramCount++}`;
        params.push(`%${destination}%`);
      }

      // Filter by operator if specified or detected
      const targetOperatorId = operator_id || req.operatorId;
      if (targetOperatorId) {
        query += ` AND t.operator_id = $${paramCount++}`;
        params.push(targetOperatorId);
      }

      query += ` ORDER BY t.departure_time`;

      const result = await db.query(query, params);
      res.json({
        success: true,
        count: result.rows.length,
        trips: result.rows
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to search trips',
        error: error.message
      });
    }
});

// Create trip - Require operator ownership
app.post('/api/trips',
  authenticateToken,
  authenticateAdmin,
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,
  async (req, res) => {
    try {
      const { route_id, departure_time, arrival_time, bus_number, total_seats, price } = req.body;

      // Verify route belongs to operator
      const routeCheck = await db.query(`
        SELECT id FROM routes WHERE id = $1 AND operator_id = $2
      `, [route_id, req.operatorId]);

      if (routeCheck.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Route not found or access denied'
        });
      }

      const result = await db.query(`
        INSERT INTO trips (route_id, departure_time, arrival_time, bus_number, total_seats, available_seats, price, operator_id)
        VALUES ($1, $2, $3, $4, $5, $5, $6, $7)
        RETURNING *
      `, [route_id, departure_time, arrival_time, bus_number, total_seats, price, req.operatorId]);

      // Auto-generate seats (if migration 012 is deployed)
      // Trigger will handle this automatically

      res.status(201).json({
        success: true,
        message: 'Trip created successfully',
        trip: result.rows[0]
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to create trip',
        error: error.message
      });
    }
});
```

---

## Step 5: Bookings API

```javascript
// Create booking - Associate with operator
app.post('/api/bookings',
  authenticateToken,  // Require login (can be passenger or agent)
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  async (req, res) => {
    try {
      const { trip_id, seat_ids, passenger_name, passenger_phone, passenger_email } = req.body;

      // Verify trip belongs to operator
      const tripCheck = await db.query(`
        SELECT id, available_seats, price FROM trips
        WHERE id = $1 AND operator_id = $2
      `, [trip_id, req.operatorId]);

      if (tripCheck.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Trip not found or access denied'
        });
      }

      const trip = tripCheck.rows[0];

      // Verify seats are available
      const seatsCheck = await db.query(`
        SELECT id FROM seats
        WHERE trip_id = $1 AND id = ANY($2::int[]) AND is_available = true AND operator_id = $3
      `, [trip_id, seat_ids, req.operatorId]);

      if (seatsCheck.rows.length !== seat_ids.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more seats are not available'
        });
      }

      const total_price = trip.price * seat_ids.length;
      const booking_reference = generateBookingReference();  // Helper function

      // Create booking
      const result = await db.query(`
        INSERT INTO bookings (trip_id, user_id, passenger_name, passenger_phone, passenger_email,
                              total_price, booking_reference, booking_status, operator_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
      `, [trip_id, req.user.id, passenger_name, passenger_phone, passenger_email,
          total_price, booking_reference, 'pending', req.operatorId]);

      const booking = result.rows[0];

      // Create booking_seats entries
      for (const seat_id of seat_ids) {
        await db.query(`
          INSERT INTO booking_seats (booking_id, seat_id, passenger_name, passenger_phone)
          VALUES ($1, $2, $3, $4)
        `, [booking.id, seat_id, passenger_name, passenger_phone]);

        // Mark seat as unavailable
        await db.query(`
          UPDATE seats SET is_available = false WHERE id = $1 AND operator_id = $2
        `, [seat_id, req.operatorId]);
      }

      res.status(201).json({
        success: true,
        message: 'Booking created successfully',
        booking: {
          ...booking,
          seats: seat_ids
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Failed to create booking',
        error: error.message
      });
    }
});

// Helper function
function generateBookingReference() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let reference = '';
  for (let i = 0; i < 6; i++) {
    reference += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return reference;
}
```

---

## Summary Checklist

### For EACH route in server.js:

- [ ] Add `tenantMiddleware.detectOperator` to detect operator from subdomain/header
- [ ] Add `tenantMiddleware.requireOperator` if operator context is required
- [ ] Add `tenantMiddleware.enforceOperatorAccess` for admin operations
- [ ] Update SELECT queries to include `WHERE operator_id = $n`
- [ ] Update INSERT queries to include `operator_id` in columns and values
- [ ] Update UPDATE queries to include `WHERE operator_id = $n`
- [ ] Update DELETE queries to include `WHERE operator_id = $n`
- [ ] Verify foreign key relationships (e.g., trip belongs to operator's route)

### Testing Checklist:

- [ ] Create 2 test operators
- [ ] Login as Operator A admin
- [ ] Create route/trip for Operator A
- [ ] Login as Operator B admin
- [ ] Try to access Operator A's routes → Should fail or return empty
- [ ] Try to create booking for Operator A's trip → Should fail
- [ ] Create route/trip for Operator B
- [ ] Verify Operator B can only see their own data

---

## Next Steps:

1. **Back up database** before making changes
2. **Deploy migrations 009-013** to add operator_id columns
3. **Update server.js** following the patterns above
4. **Test thoroughly** with multiple operators
5. **Monitor logs** for any operator_id violations

**Estimated Time:** 6-8 hours to update all routes in server.js
