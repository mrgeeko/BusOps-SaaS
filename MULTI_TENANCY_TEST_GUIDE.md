# Multi-Tenancy Testing Guide

**Date:** October 18, 2025
**Purpose:** Verify multi-tenant isolation between operators

---

## 🎯 Test Objectives

1. Verify operators can only access their own data
2. Confirm cross-operator access is blocked
3. Test middleware correctly identifies operator context
4. Validate agents can only book their operator's trips
5. Ensure super admin can see all operators

---

## 📋 Test Prerequisites

### Existing Data (from previous sessions)
- ✅ **Operator 1**: Demo Bus Company (ID: 1)
- ✅ **Operator 2**: Greenline Paribahan (ID: 2)
- ✅ **Operator 3**: Shyamoli Paribahan (ID: 3)
- ✅ **Operator 4**: Hanif Enterprise (ID: 4)

### Test Accounts Needed
- [ ] Admin for Operator 1 (Demo)
- [ ] Admin for Operator 2 (Greenline)
- [ ] Agent for Operator 1
- [ ] Agent for Operator 2
- [ ] Super Admin (platform-wide)

---

## 🧪 Test Scenarios

### Test 1: Operator Context Detection
**Goal:** Verify middleware correctly identifies operator from subdomain/header

```bash
# Test with X-Operator-Subdomain header
curl http://localhost:5000/api/routes \
  -H "X-Operator-Subdomain: greenline"

# Expected: Only Greenline routes returned
```

**Pass Criteria:**
- ✅ Response contains only routes with `operator_id = 2` (Greenline)
- ✅ Response includes `operator: "Greenline Paribahan"`

---

### Test 2: Cross-Operator Route Access (Should FAIL)
**Goal:** Verify operators cannot access other operators' routes

```bash
# Step 1: Login as Operator 1 Admin
TOKEN_OP1=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"admin123"}' \
  | jq -r '.token')

# Step 2: Try to access Operator 2's route by ID (route_id 6 belongs to Greenline)
curl http://localhost:5000/api/routes/6 \
  -H "Authorization: Bearer $TOKEN_OP1" \
  -H "X-Operator-Subdomain: demo"
```

**Pass Criteria:**
- ✅ Returns 404 "Route not found or access denied"
- ✅ Operator 1 admin cannot see Operator 2's route

---

### Test 3: Admin Dashboard Isolation
**Goal:** Verify admin dashboard shows only operator-specific data

```bash
# Login as Greenline admin
TOKEN_GREENLINE=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@greenline.com","password":"admin123"}' \
  | jq -r '.token')

# Get dashboard
curl http://localhost:5000/api/admin/dashboard \
  -H "Authorization: Bearer $TOKEN_GREENLINE" \
  -H "X-Operator-Subdomain: greenline"
```

**Pass Criteria:**
- ✅ `total_customers` count only includes Greenline customers
- ✅ `active_routes` count only includes Greenline routes
- ✅ `total_bookings` count only includes Greenline bookings
- ✅ `total_revenue` only includes Greenline revenue

---

### Test 4: Agent Booking Cross-Operator Prevention
**Goal:** Agent from Operator A cannot book Operator B's trips

```bash
# Step 1: Login as Agent from Operator 1 (Demo)
TOKEN_AGENT_DEMO=$(curl -s -X POST http://localhost:5000/api/agents/login \
  -H "Content-Type: application/json" \
  -d '{"email":"agent@demo.com","password":"agent123"}' \
  | jq -r '.token')

# Step 2: Try to book a Greenline trip (trip_id 2 belongs to Greenline)
curl -X POST http://localhost:5000/api/agents/bookings \
  -H "Authorization: Bearer $TOKEN_AGENT_DEMO" \
  -H "Content-Type: application/json" \
  -H "X-Operator-Subdomain: demo" \
  -d '{
    "trip_id": 2,
    "seat_ids": [41],
    "passenger_name": "Test Passenger",
    "passenger_phone": "+8801712345678",
    "payment_method": "cash"
  }'
```

**Pass Criteria:**
- ✅ Returns 404 "Trip not found or you do not have permission to book this trip"
- ✅ Booking is NOT created
- ✅ Agent cannot book competitor's trips

---

### Test 5: Booking Visibility Isolation
**Goal:** Operators can only see their own bookings

```bash
# Login as Operator 2 (Greenline) admin
TOKEN_OP2=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@greenline.com","password":"admin123"}' \
  | jq -r '.token')

# Get all bookings
curl http://localhost:5000/api/admin/bookings \
  -H "Authorization: Bearer $TOKEN_OP2" \
  -H "X-Operator-Subdomain: greenline"
```

**Pass Criteria:**
- ✅ Only bookings with `operator_id = 2` returned
- ✅ No Demo (operator_id = 1) bookings visible
- ✅ No Shyamoli (operator_id = 3) bookings visible

---

### Test 6: Trip Search (Public) - Multi-Operator
**Goal:** Public trip search shows trips from all operators

```bash
# Search without operator context (public search)
curl "http://localhost:5000/api/trips/search?origin=Dhaka&destination=Chittagong"
```

**Pass Criteria:**
- ✅ Returns trips from multiple operators
- ✅ Each trip includes `operator_id` field
- ✅ No authentication required

---

### Test 7: Revenue Report Isolation
**Goal:** Revenue reports show only operator-specific data

```bash
# Get revenue for Operator 1
curl http://localhost:5000/api/admin/revenue?period=month \
  -H "Authorization: Bearer $TOKEN_OP1" \
  -H "X-Operator-Subdomain: demo"

# Get revenue for Operator 2
curl http://localhost:5000/api/admin/revenue?period=month \
  -H "Authorization: Bearer $TOKEN_OP2" \
  -H "X-Operator-Subdomain: greenline"
```

**Pass Criteria:**
- ✅ Operator 1 revenue ≠ Operator 2 revenue
- ✅ Each operator sees only their own bookings in revenue report
- ✅ Popular routes differ per operator

---

### Test 8: Super Admin Access (Cross-Operator)
**Goal:** Super admin can view all operators

```bash
# Login as super admin
TOKEN_SUPER=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@busops.com","password":"super123"}' \
  | jq -r '.token')

# Get all operators
curl http://localhost:5000/api/admin/operators \
  -H "Authorization: Bearer $TOKEN_SUPER"
```

**Pass Criteria:**
- ✅ Returns all 4 operators
- ✅ Shows statistics for each operator
- ✅ Super admin routes do NOT require operator context

---

### Test 9: Agent List Isolation
**Goal:** Operators see only their own agents

```bash
# Get agents for Operator 1
curl http://localhost:5000/api/admin/agents \
  -H "Authorization: Bearer $TOKEN_OP1" \
  -H "X-Operator-Subdomain: demo"

# Get agents for Operator 2
curl http://localhost:5000/api/admin/agents \
  -H "Authorization: Bearer $TOKEN_OP2" \
  -H "X-Operator-Subdomain: greenline"
```

**Pass Criteria:**
- ✅ Each operator sees only agents with matching `operator_id`
- ✅ Agent counts differ per operator
- ✅ No cross-operator agent visibility

---

### Test 10: User Management Isolation
**Goal:** Operators see only their own users

```bash
# Get users for Operator 1
curl http://localhost:5000/api/admin/users \
  -H "Authorization: Bearer $TOKEN_OP1" \
  -H "X-Operator-Subdomain: demo"
```

**Pass Criteria:**
- ✅ Only users with `operator_id = 1` returned
- ✅ User count matches operator's actual user count
- ✅ No visibility into other operators' users

---

## 📊 Test Results Template

| Test # | Scenario | Expected | Actual | Status |
|--------|----------|----------|--------|--------|
| 1 | Operator Context Detection | Only operator's routes | | ⏳ |
| 2 | Cross-Operator Route Access | 404 error | | ⏳ |
| 3 | Admin Dashboard Isolation | Operator-specific stats | | ⏳ |
| 4 | Agent Cross-Operator Booking | 404 error | | ⏳ |
| 5 | Booking Visibility | Operator's bookings only | | ⏳ |
| 6 | Public Trip Search | All operators' trips | | ⏳ |
| 7 | Revenue Report Isolation | Operator-specific revenue | | ⏳ |
| 8 | Super Admin Access | All operators visible | | ⏳ |
| 9 | Agent List Isolation | Operator's agents only | | ⏳ |
| 10 | User Management Isolation | Operator's users only | | ⏳ |

---

## 🚨 Common Issues & Fixes

### Issue 1: "Operator context required"
**Cause:** Missing `X-Operator-Subdomain` header
**Fix:** Add header: `-H "X-Operator-Subdomain: greenline"`

### Issue 2: "Access denied"
**Cause:** User's `operator_id` doesn't match requested operator
**Fix:** Verify JWT token contains correct `operator_id`

### Issue 3: "Route not found" but route exists
**Cause:** Route belongs to different operator
**Fix:** This is correct behavior - multi-tenancy working!

---

## ✅ Success Criteria

Multi-tenancy is **FULLY FUNCTIONAL** when:

- [x] All 35+ routes filter by `operator_id`
- [ ] Test 1-10 all pass
- [ ] No cross-operator data leakage
- [ ] Server runs without errors
- [ ] Middleware correctly handles all scenarios

---

## 📝 Notes

- All tests assume existing operators and sample data from migrations
- Some tests require creating test accounts first
- Use `jq` for JSON parsing (install via `choco install jq` on Windows)
- Replace tokens and IDs with actual values from your database

---

**Last Updated:** October 18, 2025
**Tester:** Claude Code
**Status:** Ready for Testing
