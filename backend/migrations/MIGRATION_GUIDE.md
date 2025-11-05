# Database Migration Guide

## Overview
This guide provides instructions for running the critical database migrations that implement multi-tenancy, fix data relationships, and optimize the schema for production use.

## ⚠️ CRITICAL: Pre-Migration Checklist

Before running any migrations:

1. **Backup Your Database**
   ```bash
   pg_dump -U postgres -d busops_saas > backup_$(date +%Y%m%d_%H%M%S).sql
   ```

2. **Test on Development First**
   - Never run migrations directly on production
   - Test on a development/staging database first
   - Verify all data is migrated correctly

3. **Check Database Connection**
   ```bash
   psql -U postgres -d busops_saas -c "SELECT version();"
   ```

4. **Verify Existing Schema**
   ```bash
   psql -U postgres -d busops_saas -c "\dt"
   ```

## Critical Migration Order (Week 1)

These migrations MUST be run in this exact order due to dependencies:

### Migration 009: Create Operators Table
**Purpose:** Foundation for multi-tenant SaaS architecture
**Breaking Change:** No
**Estimated Time:** < 1 second
**Rollback:** Can be rolled back safely

```bash
psql -U postgres -d busops_saas -f migrations/009_create_operators_table.sql
```

**What it does:**
- Creates `operators` table (bus companies)
- Seeds 4 demo operators
- Sets up subscription management
- Adds branding and customization columns

**Verification:**
```sql
SELECT id, company_name, subdomain, subscription_status FROM operators;
```

Expected output: 4 operators (Green Line, Shyamoli, Hanif, Demo)

---

### Migration 010: Add Multi-Tenancy
**Purpose:** Implements tenant isolation across all tables
**Breaking Change:** YES - Requires application code updates
**Estimated Time:** 5-10 seconds (depends on data volume)
**Rollback:** Complex - requires removing foreign keys

```bash
psql -U postgres -d busops_saas -f migrations/010_add_multi_tenancy.sql
```

**What it does:**
- Adds `operator_id` to: routes, trips, seats, bookings, payments, users
- Creates composite indexes for performance
- Adds data validation triggers
- Creates `operator_statistics` view

**Verification:**
```sql
-- Check if operator_id was added to all tables
SELECT
  table_name,
  column_name,
  data_type
FROM information_schema.columns
WHERE column_name = 'operator_id'
  AND table_schema = 'public'
ORDER BY table_name;

-- Expected tables: routes, trips, seats, bookings, payments, users, agent_commissions

-- Check data integrity
SELECT
  'routes' as table_name,
  COUNT(*) as total,
  COUNT(operator_id) as with_operator_id
FROM routes
UNION ALL
SELECT 'trips', COUNT(*), COUNT(operator_id) FROM trips
UNION ALL
SELECT 'bookings', COUNT(*), COUNT(operator_id) FROM bookings;
```

**⚠️ IMPORTANT: Application Code Updates Required**

After running this migration, update your backend code:

1. **All INSERT queries** must include `operator_id`:
   ```javascript
   // Before
   const result = await db.query(
     'INSERT INTO routes (origin, destination) VALUES ($1, $2)',
     [origin, destination]
   );

   // After
   const result = await db.query(
     'INSERT INTO routes (origin, destination, operator_id) VALUES ($1, $2, $3)',
     [origin, destination, operatorId]
   );
   ```

2. **All SELECT queries** must filter by `operator_id`:
   ```javascript
   // Before
   const routes = await db.query('SELECT * FROM routes');

   // After
   const routes = await db.query(
     'SELECT * FROM routes WHERE operator_id = $1',
     [operatorId]
   );
   ```

3. **Set operator context** from subdomain or JWT token:
   ```javascript
   // Middleware example
   async function setOperatorContext(req, res, next) {
     const subdomain = req.hostname.split('.')[0];
     const operator = await db.query(
       'SELECT id FROM operators WHERE subdomain = $1',
       [subdomain]
     );
     req.operatorId = operator.rows[0].id;
     next();
   }
   ```

---

### Migration 011: Fix Booking-Seats Relationship
**Purpose:** Enables multi-seat group bookings
**Breaking Change:** YES - Changes booking data structure
**Estimated Time:** 5-10 seconds
**Rollback:** Complex - creates new table

```bash
psql -U postgres -d busops_saas -f migrations/011_fix_booking_seats_relationship.sql
```

**What it does:**
- Creates `booking_seats` junction table
- Migrates existing `seat_id` from bookings to `booking_seats`
- Removes `seat_id` column from bookings
- Adds `num_seats` column to bookings
- Creates helper function `create_multi_seat_booking()`
- Creates `booking_details` view

**Verification:**
```sql
-- Check junction table
SELECT COUNT(*) as booking_seat_records FROM booking_seats;

-- Check bookings table structure
SELECT column_name FROM information_schema.columns
WHERE table_name = 'bookings'
ORDER BY ordinal_position;

-- seat_id should NOT be in the list, num_seats should be present

-- Test booking_details view
SELECT
  booking_reference,
  num_seats,
  seat_numbers,
  total_price
FROM booking_details
LIMIT 5;
```

**⚠️ IMPORTANT: Application Code Updates Required**

Old booking creation:
```javascript
// DON'T USE THIS ANYMORE
const booking = await db.query(
  'INSERT INTO bookings (trip_id, seat_id, passenger_name, total_price) VALUES ($1, $2, $3, $4)',
  [tripId, seatId, passengerName, price]
);
```

New booking creation (use the helper function):
```javascript
// Use the create_multi_seat_booking function
const result = await db.query(
  `SELECT * FROM create_multi_seat_booking($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
  [
    operatorId,           // p_operator_id
    tripId,               // p_trip_id
    [seatId1, seatId2],   // p_seat_ids (array)
    ['John Doe', 'Jane'], // p_passenger_names (array)
    'John Doe',           // p_primary_passenger_name
    '+8801712345678',     // p_primary_passenger_phone
    'john@email.com',     // p_primary_passenger_email
    1400.00,              // p_total_price
    'cash'                // p_payment_method
  ]
);

const { booking_id, booking_reference } = result.rows[0];
```

---

### Migration 012: Add Automatic Seat Generation
**Purpose:** Eliminates manual seat creation for trips
**Breaking Change:** No
**Estimated Time:** 10-30 seconds (backfills existing trips)
**Rollback:** Safe - can be rolled back

```bash
psql -U postgres -d busops_saas -f migrations/012_add_seat_generation_trigger.sql
```

**What it does:**
- Adds `seat_layout` and `total_seats` to trips table
- Adds `seat_type`, `row_number`, `column_position` to seats table
- Creates automatic seat generation trigger
- Backfills seats for existing trips
- Creates `trip_seat_map` view

**Verification:**
```sql
-- Check trip configuration
SELECT
  id,
  bus_number,
  total_seats,
  seat_layout,
  seats_generated,
  available_seats
FROM trips
LIMIT 10;

-- Check generated seats
SELECT
  t.id as trip_id,
  t.bus_number,
  COUNT(s.id) as seats_count,
  COUNT(CASE WHEN s.is_available THEN 1 END) as available_count
FROM trips t
LEFT JOIN seats s ON t.id = s.trip_id
GROUP BY t.id, t.bus_number
ORDER BY t.id
LIMIT 10;

-- View seat map
SELECT * FROM trip_seat_map WHERE trip_id = 1 ORDER BY row_number, column_position;
```

**How to use:**
```javascript
// New trips automatically get seats generated
const trip = await db.query(
  `INSERT INTO trips (
    operator_id, route_id, departure_time, bus_number,
    total_seats, seat_layout
  ) VALUES ($1, $2, $3, $4, $5, $6)
  RETURNING id`,
  [operatorId, routeId, departureTime, busNumber, 40, '2x2']
);

// Seats are automatically created by trigger!

// Supported layouts:
// '2x2' - 4 seats per row (standard bus) - 40 seats total
// '2x3' - 5 seats per row (larger bus) - 50 seats total
// '1x2' - 3 seats per row (luxury bus) - 30 seats total

// To regenerate seats for a trip:
await db.query('SELECT regenerate_trip_seats($1)', [tripId]);
```

---

### Migration 013: Fix User Roles Consistency
**Purpose:** Consolidates user_type and role columns
**Breaking Change:** YES - Changes authentication column names
**Estimated Time:** 2-5 seconds
**Rollback:** Complex - drops old columns

```bash
psql -U postgres -d busops_saas -f migrations/013_fix_user_roles_consistency.sql
```

**What it does:**
- Creates `user_role_type` enum
- Adds `role_type` column to users
- Migrates data from `user_type` and `role` columns
- Drops old `user_type` and `role` columns
- Creates `user_permissions` view
- Adds permission helper functions

**Verification:**
```sql
-- Check user roles
SELECT
  role_type,
  COUNT(*) as count
FROM users
GROUP BY role_type
ORDER BY count DESC;

-- Check user permissions view
SELECT
  user_id,
  email,
  role_type,
  company_name,
  permissions -> 'manage_bookings' as can_manage_bookings
FROM user_permissions
LIMIT 10;

-- Test permission functions
SELECT user_has_permission(1, 'manage_routes');
SELECT * FROM get_user_role_info(1);
```

**⚠️ IMPORTANT: Application Code Updates Required**

Update authentication queries:
```javascript
// Before
const user = await db.query(
  'SELECT id, email, role FROM users WHERE email = $1',
  [email]
);

// After
const user = await db.query(
  'SELECT id, email, role_type FROM users WHERE email = $1',
  [email]
);

// Check permissions
const hasPermission = await db.query(
  'SELECT user_has_permission($1, $2)',
  [userId, 'manage_bookings']
);

// Available role types:
// - 'super_admin'     - Platform administrator
// - 'operator_admin'  - Bus company owner
// - 'operator_staff'  - Bus company staff
// - 'agent'          - Booking agent
// - 'passenger'      - End customer
```

Update JWT token generation:
```javascript
// Before
const token = jwt.sign(
  { id: user.id, email: user.email, role: user.role },
  JWT_SECRET
);

// After
const token = jwt.sign(
  { id: user.id, email: user.email, role_type: user.role_type, operator_id: user.operator_id },
  JWT_SECRET
);
```

---

## Post-Migration Checklist

After running all migrations:

### 1. Verify Database Integrity
```sql
-- Check for NULL operator_ids (should be 0)
SELECT 'routes' as table_name, COUNT(*) FROM routes WHERE operator_id IS NULL
UNION ALL
SELECT 'trips', COUNT(*) FROM trips WHERE operator_id IS NULL
UNION ALL
SELECT 'bookings', COUNT(*) FROM bookings WHERE operator_id IS NULL;

-- Check booking_seats relationship
SELECT
  b.id,
  b.booking_reference,
  b.num_seats,
  COUNT(bs.id) as actual_seats
FROM bookings b
LEFT JOIN booking_seats bs ON b.id = bs.booking_id
GROUP BY b.id, b.booking_reference, b.num_seats
HAVING b.num_seats != COUNT(bs.id);

-- Should return 0 rows

-- Check seat generation
SELECT
  COUNT(*) as trips_without_seats
FROM trips t
LEFT JOIN seats s ON t.id = s.trip_id
WHERE t.deleted_at IS NULL
GROUP BY t.id
HAVING COUNT(s.id) = 0;

-- Should return 0
```

### 2. Update Environment Variables
```bash
# Add to .env
ENABLE_MULTI_TENANCY=true
REQUIRE_OPERATOR_CONTEXT=true
DEFAULT_OPERATOR_ID=1  # For development only
```

### 3. Update Application Code

Create middleware for operator context:
```javascript
// middleware/operatorContext.js
const setOperatorContext = async (req, res, next) => {
  try {
    // Option 1: From subdomain
    const subdomain = req.hostname.split('.')[0];
    const operator = await db.query(
      'SELECT id FROM operators WHERE subdomain = $1 AND is_active = true',
      [subdomain]
    );

    // Option 2: From JWT token
    if (!operator.rows[0] && req.user) {
      req.operatorId = req.user.operator_id;
    } else {
      req.operatorId = operator.rows[0]?.id;
    }

    if (!req.operatorId) {
      return res.status(400).json({ error: 'Invalid operator context' });
    }

    next();
  } catch (error) {
    next(error);
  }
};

module.exports = setOperatorContext;
```

Apply to all routes:
```javascript
// routes/trips.js
const setOperatorContext = require('../middleware/operatorContext');

router.get('/trips', setOperatorContext, async (req, res) => {
  const { operatorId } = req;
  const trips = await db.query(
    'SELECT * FROM trips WHERE operator_id = $1 AND deleted_at IS NULL',
    [operatorId]
  );
  res.json(trips.rows);
});
```

### 4. Test Critical Paths

```bash
# Test operator creation
curl -X POST http://localhost:5000/api/operators \
  -H "Content-Type: application/json" \
  -d '{
    "company_name": "Test Transport",
    "subdomain": "test",
    "contact_email": "test@example.com",
    "contact_phone": "+8801712345678"
  }'

# Test route creation (should require operator_id)
curl -X POST http://localhost:5000/api/routes \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "origin": "Dhaka",
    "destination": "Chittagong",
    "distance_km": 244
  }'

# Test trip creation (should auto-generate seats)
curl -X POST http://localhost:5000/api/trips \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "route_id": 1,
    "departure_time": "2025-01-20 08:00:00",
    "bus_number": "DM-GA-1234",
    "total_seats": 40,
    "seat_layout": "2x2"
  }'

# Test multi-seat booking
curl -X POST http://localhost:5000/api/bookings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "trip_id": 1,
    "seat_ids": [1, 2],
    "passenger_names": ["John Doe", "Jane Doe"],
    "primary_passenger": {
      "name": "John Doe",
      "phone": "+8801712345678",
      "email": "john@example.com"
    },
    "total_price": 1400.00,
    "payment_method": "cash"
  }'
```

### 5. Monitor Performance

```sql
-- Check index usage
SELECT
  schemaname,
  tablename,
  indexname,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan DESC;

-- Check slow queries
SELECT
  query,
  calls,
  total_time,
  mean_time,
  max_time
FROM pg_stat_statements
WHERE query LIKE '%operator_id%'
ORDER BY mean_time DESC
LIMIT 10;
```

---

## Rollback Procedures

If something goes wrong, here are rollback procedures:

### Rollback Migration 013 (User Roles)
```sql
BEGIN;

-- Recreate old columns
ALTER TABLE users ADD COLUMN user_type VARCHAR(50);
ALTER TABLE users ADD COLUMN role VARCHAR(50);

-- Migrate data back
UPDATE users SET user_type = role_type::TEXT;
UPDATE users SET role = role_type::TEXT;

-- Drop new column
ALTER TABLE users DROP COLUMN role_type;

-- Drop enum type
DROP TYPE user_role_type CASCADE;

COMMIT;
```

### Rollback Migration 012 (Seat Generation)
```sql
BEGIN;

-- Drop trigger
DROP TRIGGER IF EXISTS trigger_generate_seats_on_trip_insert ON trips;

-- Drop function
DROP FUNCTION IF EXISTS generate_seats_for_trip();

-- Remove columns
ALTER TABLE trips DROP COLUMN IF EXISTS seat_layout;
ALTER TABLE trips DROP COLUMN IF EXISTS total_seats;
ALTER TABLE trips DROP COLUMN IF EXISTS seats_generated;

ALTER TABLE seats DROP COLUMN IF EXISTS seat_type;
ALTER TABLE seats DROP COLUMN IF EXISTS row_number;
ALTER TABLE seats DROP COLUMN IF EXISTS column_position;

COMMIT;
```

### Rollback Migration 011 (Booking-Seats)
⚠️ **DANGEROUS - Data loss possible**

```sql
BEGIN;

-- Add seat_id back to bookings
ALTER TABLE bookings ADD COLUMN seat_id INTEGER;

-- Migrate first seat from booking_seats (loses multi-seat bookings!)
UPDATE bookings b
SET seat_id = (
  SELECT seat_id FROM booking_seats
  WHERE booking_id = b.id
  LIMIT 1
);

-- Drop junction table (loses multi-seat data!)
DROP TABLE booking_seats CASCADE;

-- Drop function
DROP FUNCTION create_multi_seat_booking CASCADE;

COMMIT;
```

### Rollback Migration 010 (Multi-Tenancy)
⚠️ **VERY DANGEROUS - Major schema change**

```sql
BEGIN;

-- Remove operator_id from all tables
ALTER TABLE routes DROP COLUMN operator_id CASCADE;
ALTER TABLE trips DROP COLUMN operator_id CASCADE;
ALTER TABLE seats DROP COLUMN operator_id CASCADE;
ALTER TABLE bookings DROP COLUMN operator_id CASCADE;
ALTER TABLE payments DROP COLUMN operator_id CASCADE;

-- Drop view
DROP VIEW operator_statistics;

COMMIT;
```

### Rollback Migration 009 (Operators Table)
```sql
BEGIN;
DROP TABLE operators CASCADE;
COMMIT;
```

---

## Troubleshooting

### Error: "operator_id cannot be null"
**Solution:** Ensure operator context is set in middleware

### Error: "Route does not belong to operator"
**Solution:** Check that route.operator_id matches trip.operator_id

### Error: "All seats in a booking must be from the same trip"
**Solution:** Verify all seat_ids in the booking belong to the same trip_id

### Error: "Seat already booked"
**Solution:** Check seat availability before booking

### Slow Queries After Migration
**Solution:** Run `ANALYZE` to update query planner statistics:
```sql
ANALYZE routes;
ANALYZE trips;
ANALYZE seats;
ANALYZE bookings;
ANALYZE booking_seats;
```

---

## Production Deployment Checklist

- [ ] Database backup completed
- [ ] Tested on staging environment
- [ ] Application code updated for multi-tenancy
- [ ] Environment variables configured
- [ ] Operator context middleware implemented
- [ ] All 5 critical migrations run successfully
- [ ] Data integrity verified
- [ ] Performance benchmarks acceptable
- [ ] Rollback procedures documented
- [ ] Team trained on new schema
- [ ] Monitoring alerts configured
- [ ] API documentation updated

---

## Support

For issues or questions:
1. Check the DATABASE_OPTIMIZATION_REPORT.md
2. Review migration SQL comments
3. Test queries in development first
4. Contact database administrator before production changes

---

**Last Updated:** 2025-01-15
**Schema Version:** 013
**Status:** Production Ready ✅
