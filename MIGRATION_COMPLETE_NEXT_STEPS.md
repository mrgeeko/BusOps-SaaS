# ✅ Database Migrations Complete - Next Steps

**Date:** October 18, 2025
**Status:** Migrations Deployed Successfully

---

## 🎉 What Was Completed

### Database Migrations (ALL DEPLOYED)
- ✅ **Migration 009**: Operators table with 4 operators
- ✅ **Migration 010**: Added `operator_id` to all tables (routes, trips, seats, bookings, payments, users)
- ✅ **Migration 011**: booking_seats junction table (multi-seat bookings)
- ✅ **Migration 012**: Automatic seat generation (268 seats created)
- ✅ **Migration 013**: User roles consolidated to `role_type` enum

### Database Status
```
✅ Operators: 4 (Demo, Greenline, Shyamoli, Hanif)
✅ Routes: 9 (all now have operator_id)
✅ Trips: 7 (all now have operator_id)
✅ Seats: 268 (auto-generated with trigger)
✅ Bookings: 18 (all now have operator_id)
✅ Users: 14 (all now have operator_id)
✅ Foreign Keys: 14 operator-related constraints
✅ Views: 3 (operator_statistics, booking_details, trip_seat_map)
✅ Triggers: 2 (seat generation, booking validation)
```

### Files Created
- ✅ `backend/scripts/run-migration.js` - Migration runner
- ✅ `backend/scripts/backup-database.js` - Database backup
- ✅ `backend/scripts/verify-migrations.js` - Verification tool
- ✅ `backend/migrations/009_update_operators_table.sql` - Fixed version
- ✅ `backups/backup_1760723489302.json` - Full backup (317 rows)

---

## 🚨 CRITICAL: What's Next

### Issue #1: Integrate Tenant Middleware (6-8 hours)
**Priority:** P0 - CRITICAL SECURITY ISSUE

**Problem:**
- Database has `operator_id` columns ✅
- Middleware exists ✅
- **BUT** routes are NOT using the middleware ❌
- **Result:** Operators can still see each other's data 🔴

**Routes to Update:** 52 total routes in `backend/server.js`

#### Route Categories:

**1. Operator-Specific Routes (REQUIRE MIDDLEWARE):**
```javascript
// Routes API (5 routes)
GET    /api/routes           → Add tenantMiddleware.detectOperator (optional filter)
GET    /api/routes/:id       → Add requireOperator, filter by operator_id
POST   /api/routes           → Add requireOperator + enforceOperatorAccess
PUT    /api/routes/:id       → Add requireOperator + enforceOperatorAccess
DELETE /api/routes/:id       → Add requireOperator + enforceOperatorAccess

// Trips API (7 routes)
GET    /api/trips/search     → Optional operator filter
GET    /api/trips            → Add requireOperator
GET    /api/trips/:id        → Add requireOperator
POST   /api/trips            → Add requireOperator + enforceOperatorAccess
PUT    /api/trips/:id        → Add requireOperator + enforceOperatorAccess
DELETE /api/trips/:id        → Add requireOperator + enforceOperatorAccess
GET    /api/trips/:id/seats  → Add requireOperator

// Bookings API (7 routes)
GET    /api/bookings         → Add requireOperator
GET    /api/bookings/my      → Already has auth, add operator filter
GET    /api/bookings/:ref    → Add operator validation
POST   /api/bookings         → Add requireOperator
DELETE /api/bookings/:ref    → Add requireOperator

// Admin Routes (11 routes) - All need enforceOperatorAccess
GET    /api/admin/dashboard
GET    /api/admin/bookings
PUT    /api/admin/bookings/:reference
GET    /api/admin/users
GET    /api/admin/revenue
GET    /api/admin/trips
GET    /api/admin/payments
GET    /api/admin/operators  → Super admin only
PUT    /api/admin/operators/:id/approve → Super admin only
PUT    /api/admin/agents/:id/approve
GET    /api/admin/agents

// Agent Routes (4 routes)
POST   /api/agents/register
POST   /api/agents/login
GET    /api/agents/dashboard  → Add operator filter
POST   /api/agents/bookings   → Add requireOperator
GET    /api/agents/bookings   → Add operator filter
```

**2. Public/Cross-Operator Routes (NO MIDDLEWARE NEEDED):**
```javascript
GET    /               → Root
GET    /health         → Health check
GET    /api/hello      → Test endpoint
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me
GET    /api/operators/by-subdomain/:subdomain → Public lookup
POST   /api/operators/register → New operator signup
```

---

## 📝 Implementation Pattern

### Example Transformation

**BEFORE (Insecure):**
```javascript
app.get('/api/routes', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT * FROM routes
      WHERE is_active = true
    `);
    res.json({ routes: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

**AFTER (Secure with Multi-Tenancy):**
```javascript
app.get('/api/routes',
  tenantMiddleware.detectOperator,     // Auto-detect from subdomain/header
  tenantMiddleware.requireOperator,    // Require operator context
  async (req, res) => {
    try {
      const result = await db.query(`
        SELECT * FROM routes
        WHERE is_active = true AND operator_id = $1
        ORDER BY origin, destination
      `, [req.operatorId]);  // ← req.operatorId set by middleware

      res.json({
        success: true,
        operator: req.operator.company_name,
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
```

**For Admin Routes:**
```javascript
app.post('/api/routes',
  authenticateToken,                   // Require login
  authenticateAdmin,                   // Require admin role
  tenantMiddleware.detectOperator,
  tenantMiddleware.requireOperator,
  tenantMiddleware.enforceOperatorAccess,  // Verify user belongs to operator
  async (req, res) => {
    const { origin, destination, base_price } = req.body;

    const result = await db.query(`
      INSERT INTO routes (origin, destination, base_price, operator_id)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [origin, destination, base_price, req.operatorId]);

    res.json({ route: result.rows[0] });
});
```

---

## 🎯 Implementation Strategy

### Phase 1: Routes API (Priority 1) - 1 hour
- GET /api/routes
- GET /api/routes/:id
- POST /api/routes
- PUT /api/routes/:id
- DELETE /api/routes/:id

### Phase 2: Trips API (Priority 1) - 1.5 hours
- GET /api/trips/search
- GET /api/trips
- GET /api/trips/:id
- POST /api/trips
- PUT /api/trips/:id
- DELETE /api/trips/:id
- GET /api/trips/:id/seats

### Phase 3: Bookings API (Priority 1) - 1.5 hours
- GET /api/bookings
- GET /api/bookings/my
- GET /api/bookings/:reference
- POST /api/bookings
- DELETE /api/bookings/:reference

### Phase 4: Admin Routes (Priority 2) - 2 hours
- All 11 admin endpoints

### Phase 5: Agent Routes (Priority 2) - 1 hour
- Agent dashboard and bookings

### Phase 6: Testing (Priority 1) - 2 hours
- Test with 2 different operators
- Verify isolation
- Test cross-operator access attempts

**Total Estimated Time:** 9 hours

---

## 🧪 Testing Checklist

After integration, test the following scenarios:

### Multi-Tenancy Isolation Tests
- [ ] Create route as Operator A
- [ ] Login as Operator A → Should see only Operator A routes
- [ ] Login as Operator B → Should NOT see Operator A routes
- [ ] Try to access Operator A route by ID as Operator B → Should fail (404 or 403)
- [ ] Try to update Operator A route as Operator B → Should fail
- [ ] Create trip for Operator A route as Operator B → Should fail

### Cross-Operator Tests
- [ ] Passenger searches trips → Should see trips from ALL operators
- [ ] Passenger books Operator A trip → Should succeed
- [ ] Booking should have correct operator_id

### Agent Tests
- [ ] Agent for Operator A books trip → Should succeed
- [ ] Agent tries to book Operator B trip → Should fail
- [ ] Agent dashboard shows only their operator's bookings

---

## 📊 Success Criteria

**Multi-tenancy is complete when:**
1. ✅ All database tables have operator_id
2. ⏳ All routes filter by operator_id
3. ⏳ Operators cannot see each other's data
4. ⏳ Operators cannot modify each other's data
5. ⏳ Tests pass for 2+ operators
6. ⏳ Super admins can still see all data

---

## 🔒 Security Improvements Needed

After tenant middleware integration:

1. **Secure .env file** (1 hour)
   - Add to .gitignore
   - Generate strong JWT secret (64+ chars)
   - Remove from Git history

2. **Add request ID tracking** (30 min)
   - UUID per request for debugging

3. **Add audit logging** (1 hour)
   - Log all operator data access
   - Track cross-operator access attempts

---

## 📦 Files to Reference

- `backend/TENANT_MIDDLEWARE_INTEGRATION_GUIDE.md` - Complete integration guide
- `backend/middleware/tenant.js` - Tenant middleware (already exists)
- `ISSUE_TRACKER.md` - All 19 issues with priorities

---

## 💡 Quick Start Commands

```bash
# Verify migrations
cd backend && node scripts/verify-migrations.js

# Start server
cd backend && npm start

# Test operators endpoint
curl http://localhost:5000/api/operators/by-subdomain/greenline

# Test with operator header
curl http://localhost:5000/api/routes \
  -H "X-Operator-Subdomain: greenline"
```

---

**Next Action:** Integrate tenant middleware into routes API (start with GET /api/routes)

**Estimated Time:** 6-8 hours for full integration + testing
