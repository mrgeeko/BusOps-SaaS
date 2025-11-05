# Day 10 Plan - Multi-Tenancy API Integration

**Date:** October 15, 2025
**Status:** In Progress
**Priority:** CRITICAL

---

## Objective

Integrate the multi-tenancy database schema (created on Day 9) into the backend API by:
1. Updating JWT tokens to include `operator_id` and `user_type`
2. Applying tenant middleware to protect routes
3. Adding operator filtering to all queries
4. Creating operator management endpoints

---

## Tasks Breakdown

### Task 1: Update JWT Token Generation ✅ IN PROGRESS
**Files:** `backend/server.js`

**What to Change:**
1. **Registration endpoint** (line ~130): Fetch `operator_id` and `user_type` from DB
2. **Login endpoint** (line ~187): Add `operator_id`, `user_type` to SELECT query
3. **JWT sign** (lines ~139-147, ~223-231): Add `operator_id` and `user_type` to token payload

**Current JWT Payload:**
```javascript
{
  id: user.id,
  email: user.email,
  role: user.role
}
```

**New JWT Payload:**
```javascript
{
  id: user.id,
  email: user.email,
  role: user.role,
  user_type: user.user_type || user.role, // Fallback for backward compat
  operator_id: user.operator_id || null
}
```

---

### Task 2: Import Tenant Middleware
**Files:** `backend/server.js`

Add at top of file:
```javascript
const tenantMiddleware = require('./middleware/tenant');
```

---

### Task 3: Apply Global Middleware
**Files:** `backend/server.js`

Add after line 39 (after logging middleware):
```javascript
// 4. Tenant detection - auto-detect operator from subdomain/header
app.use(tenantMiddleware.detectOperator);
```

---

### Task 4: Update Endpoints with Operator Filtering

#### 4.1 Trip Search Endpoint (line ~487)
**Current:** No operator filtering
**New:** Add optional operator filtering

```javascript
// Add after line 501 (busType filter)
// Filter by operator (if on subdomain or specified)
if (req.operatorId) {
  conditions.push(`t.operator_id = $${paramCount++}`);
  values.push(req.operatorId);
}
```

#### 4.2 Create Booking Endpoint (line ~1125)
**Current:** No operator_id saved
**New:** Get operator_id from trip and save to booking

```javascript
// After line 1168 (const trip = tripResult.rows[0])
const operatorId = trip.operator_id;

// In INSERT query (line ~1179), add operator_id column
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
  operator_id  // NEW
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)

// Add operatorId to values array (line ~1194)
[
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
  user_id,
  operatorId  // NEW
]
```

#### 4.3 Admin Dashboard (line ~1625)
**Current:** Shows all data
**New:** Filter by operator for operator_admin users

```javascript
// After line 1626, add operator filtering logic
let operatorFilter = '';
const filterValues = [];

if (req.user.user_type === 'operator_admin' && req.user.operator_id) {
  operatorFilter = 'WHERE operator_id = $1';
  filterValues.push(req.user.operator_id);
}

// Update all subqueries to include operator filter
const stats = await db.query(`
  SELECT
    (SELECT COUNT(*) FROM users WHERE role = 'customer' ${req.user.operator_id ? 'AND operator_id = $1' : ''}) as total_customers,
    (SELECT COUNT(*) FROM routes WHERE is_active = true ${req.user.operator_id ? 'AND operator_id = $1' : ''}) as active_routes,
    ...
`, req.user.operator_id ? [req.user.operator_id] : []);
```

---

### Task 5: Create Operator Management Endpoints

#### 5.1 Get Operator by Subdomain (PUBLIC)
```javascript
// GET /api/operators/by-subdomain/:subdomain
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
        company_tagline,
        settings
      FROM operators
      WHERE subdomain = $1 AND status = 'active'
    `, [subdomain]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Operator not found'
      });
    }

    res.json({
      success: true,
      operator: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching operator:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch operator'
    });
  }
});
```

#### 5.2 Register New Operator
```javascript
// POST /api/operators/register
app.post('/api/operators/register', async (req, res) => {
  try {
    const {
      company_name,
      subdomain,
      contact_name,
      contact_email,
      contact_phone,
      address,
      business_registration_no
    } = req.body;

    // Validate required fields
    if (!company_name || !subdomain || !contact_email || !contact_phone) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      });
    }

    // Check subdomain availability
    const existing = await db.query(
      'SELECT id FROM operators WHERE subdomain = $1',
      [subdomain.toLowerCase()]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Subdomain already taken'
      });
    }

    // Create operator
    const result = await db.query(`
      INSERT INTO operators (
        company_name,
        subdomain,
        contact_name,
        contact_email,
        contact_phone,
        address,
        business_registration_no,
        status,
        subscription_status,
        subscription_start_date
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', 'trial', CURRENT_DATE)
      RETURNING *
    `, [
      company_name,
      subdomain.toLowerCase(),
      contact_name,
      contact_email,
      contact_phone,
      address || null,
      business_registration_no || null
    ]);

    res.status(201).json({
      success: true,
      message: 'Operator registration submitted for review',
      operator: result.rows[0]
    });
  } catch (error) {
    console.error('Error registering operator:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register operator'
    });
  }
});
```

#### 5.3 List All Operators (ADMIN ONLY)
```javascript
// GET /api/admin/operators
app.get('/api/admin/operators', authenticateToken, authenticateAdmin, async (req, res) => {
  try {
    const { status } = req.query;

    let query = `
      SELECT
        id,
        company_name,
        subdomain,
        status,
        subscription_plan,
        subscription_status,
        contact_name,
        contact_email,
        contact_phone,
        created_at
      FROM operators
    `;

    const values = [];
    if (status) {
      query += ' WHERE status = $1';
      values.push(status);
    }

    query += ' ORDER BY created_at DESC';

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
      message: 'Failed to fetch operators'
    });
  }
});
```

#### 5.4 Approve Operator (SUPER ADMIN ONLY)
```javascript
// PUT /api/admin/operators/:id/approve
app.put('/api/admin/operators/:id/approve', authenticateToken, authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    // Only super admins can approve
    if (req.user.user_type !== 'super_admin' && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only super admins can approve operators'
      });
    }

    const result = await db.query(`
      UPDATE operators
      SET status = 'active',
          subscription_status = 'active',
          approved_by = $1,
          approved_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `, [req.user.id, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Operator not found'
      });
    }

    res.json({
      success: true,
      message: 'Operator approved successfully',
      operator: result.rows[0]
    });
  } catch (error) {
    console.error('Error approving operator:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to approve operator'
    });
  }
});
```

---

## Implementation Order

1. ✅ **Task 1** - Update JWT tokens (CRITICAL - affects all authentication)
2. ✅ **Task 2** - Import middleware
3. ✅ **Task 3** - Apply global middleware
4. **Task 4.1** - Update trip search (HIGH - passenger-facing)
5. **Task 4.2** - Update booking creation (HIGH - passenger-facing)
6. **Task 5.1** - Get operator by subdomain (HIGH - frontend needs this)
7. **Task 5.2** - Operator registration (MEDIUM)
8. **Task 5.3** - List operators (MEDIUM)
9. **Task 5.4** - Approve operators (MEDIUM)
10. **Task 4.3** - Update admin dashboard (LOW - can be done later)

---

## Testing Checklist

### After Task 1 (JWT Updates):
- [ ] Login as existing user - verify JWT includes operator_id and user_type
- [ ] Register new user - verify JWT includes operator_id and user_type
- [ ] Check /api/auth/me - verify user data returned correctly

### After Task 4.1 (Trip Search):
- [ ] Search trips without operator - returns all trips
- [ ] Search trips with operator subdomain - returns only that operator's trips
- [ ] Search on greenline.busops.app - only shows Greenline trips

### After Task 4.2 (Booking):
- [ ] Create booking - verify operator_id saved
- [ ] Check database - booking.operator_id matches trip.operator_id

### After Task 5.1 (Get Operator):
- [ ] GET /api/operators/by-subdomain/demo - returns demo operator
- [ ] GET /api/operators/by-subdomain/invalid - returns 404

### After Task 5.2 (Register Operator):
- [ ] Register new operator - status = 'pending'
- [ ] Check database - operator created correctly
- [ ] Try duplicate subdomain - returns 409 error

---

## Breaking Changes

### JWT Token Structure Changed
**Impact:** Existing JWT tokens in localStorage will NOT have `operator_id` or `user_type`

**Migration Strategy:**
1. Update backend to handle tokens WITHOUT these fields (use fallbacks)
2. Users will get new tokens on next login
3. Frontend should not break with old tokens

**Fallback Logic:**
```javascript
const user_type = req.user.user_type || req.user.role; // fallback to role
const operator_id = req.user.operator_id || null; // default to null
```

---

## SQL Queries to Update

### Count Queries Needing Operator Filter:
1. `SELECT COUNT(*) FROM users` → Add `WHERE operator_id = ?`
2. `SELECT COUNT(*) FROM routes` → Add `WHERE operator_id = ?`
3. `SELECT COUNT(*) FROM trips` → Add `WHERE operator_id = ?`
4. `SELECT COUNT(*) FROM bookings` → Add `WHERE operator_id = ?`

### List Queries Needing Operator Filter:
1. `/api/routes` - Add `WHERE operator_id = ?`
2. `/api/trips` - Add `WHERE operator_id = ?`
3. `/api/bookings` - Add `WHERE operator_id = ?`
4. `/api/admin/bookings` - Add `WHERE operator_id = ?`
5. `/api/admin/trips` - Add `WHERE operator_id = ?`

---

## Estimated Time

| Task | Time Estimate |
|------|---------------|
| Task 1 - JWT Updates | 30 min |
| Task 2-3 - Middleware | 10 min |
| Task 4.1 - Trip Search | 20 min |
| Task 4.2 - Booking | 20 min |
| Task 5.1-5.4 - Operator Endpoints | 60 min |
| Testing | 30 min |
| **Total** | **~3 hours** |

---

## Success Criteria

Day 10 is complete when:

✅ JWT tokens include `operator_id` and `user_type`
✅ Tenant middleware detects operator from subdomain
✅ Trip search filters by operator when on subdomain
✅ Bookings save operator_id correctly
✅ Get operator by subdomain endpoint works
✅ Operator registration endpoint works
✅ No breaking changes for existing users
✅ All tests pass

---

**Status:** Ready to implement
**Next Step:** Start with Task 1 (Update JWT tokens)
