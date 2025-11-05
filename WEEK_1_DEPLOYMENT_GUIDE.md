# 🚀 Week 1 Deployment Guide - Phase 1 Start
## Step-by-Step Instructions to Deploy Critical Migrations

**Date:** January 2025
**Status:** Ready to Execute
**Estimated Time:** 2-3 hours

---

## ⚠️ CRITICAL: Before You Start

### Prerequisites Checklist:
- [ ] PostgreSQL installed and running
- [ ] Database `busops_db` exists
- [ ] Can connect to database with user `postgres`
- [ ] Node.js and npm installed
- [ ] Backend server can start (`npm start` in backend folder)

---

## 📋 Step 1: Backup Current Database (15 minutes)

### Option A: Using pgAdmin (Recommended for Windows)

1. **Open pgAdmin** (installed with PostgreSQL)
2. **Connect to your server**
   - Right-click on "Servers" → Connect
   - Password: `Rafi6961.`

3. **Backup the database**
   - Right-click on `busops_db` database
   - Click "Backup..."
   - **Filename:** `backup_before_phase1_YYYYMMDD.backup`
   - **Format:** Custom
   - Click "Backup"
   - **Save location:** `C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\backups\`

### Option B: Using Command Line

```bash
# Create backups folder if it doesn't exist
mkdir -p "C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\backups"

# Run pg_dump (adjust path to your PostgreSQL installation)
"C:\Program Files\PostgreSQL\16\bin\pg_dump.exe" -U postgres -h localhost -p 5432 busops_db > "C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\backups\backup_before_phase1_20250115.sql"
```

### Option C: Using DBeaver / DataGrip

1. Connect to `busops_db`
2. Right-click database → Tools → Dump Database
3. Save to backups folder

---

## 📊 Step 2: Check Current Database State (10 minutes)

Run these queries in pgAdmin or your SQL client to understand current state:

```sql
-- 1. Check which migrations have been run
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- Expected tables:
-- routes, trips, seats, bookings, payments, users, agents, agent_commissions

-- 2. Check if operator_id exists in tables
SELECT
    table_name,
    column_name,
    data_type
FROM information_schema.columns
WHERE column_name = 'operator_id'
    AND table_schema = 'public'
ORDER BY table_name;

-- If you see operator_id in routes, trips, bookings, etc.,
-- then Day 9 migration was already run!

-- 3. Count existing data
SELECT 'routes' as table_name, COUNT(*) as count FROM routes
UNION ALL
SELECT 'trips', COUNT(*) FROM trips
UNION ALL
SELECT 'bookings', COUNT(*) FROM bookings
UNION ALL
SELECT 'users', COUNT(*) FROM users;

-- 4. Check if operators table exists
SELECT EXISTS (
    SELECT FROM information_schema.tables
    WHERE table_schema = 'public'
    AND table_name = 'operators'
);
-- If FALSE, need to run migration 009
-- If TRUE, migration 009 already done
```

**Document your findings:**
```
Current State (fill this in):
- operators table exists: YES / NO
- operator_id in routes: YES / NO
- operator_id in trips: YES / NO
- booking_seats table exists: YES / NO
- seats have seat_type column: YES / NO
- users have role_type column: YES / NO

Total data:
- Routes: ___
- Trips: ___
- Bookings: ___
- Users: ___
```

---

## 🗄️ Step 3: Deploy Migrations (60-90 minutes)

### Migration Execution Order:

```
009 → 010 → 011 → 012 → 013
 ↓      ↓      ↓      ↓      ↓
Operators → Multi-Tenancy → Booking-Seats → Auto-Seats → User Roles
```

### 🟢 Migration 009: Create Operators Table

**File:** `backend/migrations/009_create_operators_table.sql`

**What it does:**
- Creates `operators` table (bus companies)
- Seeds 4 demo operators (Green Line, Shyamoli, Hanif, Demo)

**How to run:**

#### Method 1: pgAdmin
1. Open pgAdmin
2. Connect to `busops_db`
3. Click "Query Tool" button (or Tools → Query Tool)
4. **Load the file:**
   - File → Open → Navigate to `C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\backend\migrations\009_create_operators_table.sql`
5. Click "Execute" (▶️ button) or press F5
6. **Check for success:** Look for green checkmark and "✅" messages in output

**Verification:**
```sql
-- Should return 4 operators
SELECT id, company_name, subdomain, subscription_status
FROM operators
ORDER BY id;

-- Expected output:
-- 1 | Green Line Paribahan | greenline | trial
-- 2 | Shyamoli Paribahan | shyamoli | trial
-- 3 | Hanif Enterprise | hanif | trial
-- 4 | Demo Bus Operator | demo | trial
```

**✅ Success Criteria:** 4 operators created, no errors

---

### 🟢 Migration 010: Add Multi-Tenancy

**File:** `backend/migrations/010_add_multi_tenancy.sql`

**What it does:**
- Adds `operator_id` to routes, trips, seats, bookings, payments, users
- Creates composite indexes
- Adds data validation triggers
- Migrates existing data to operator_id = 1

**⚠️ IMPORTANT:**
- This migration assigns ALL existing data to operator_id = 1 (Green Line)
- If you want different data distribution, modify the migration first

**How to run:**

1. Open migration file in pgAdmin Query Tool
2. **Review before executing:** Check that data will be assigned to correct operator
3. Execute the migration
4. **Watch for progress:** Migration prints status messages

**Verification:**
```sql
-- Check operator_id was added to all tables
SELECT
    table_name,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE column_name = 'operator_id'
    AND table_schema = 'public'
ORDER BY table_name;

-- Should see operator_id in:
-- routes, trips, seats, bookings, payments, users, agent_commissions

-- Verify data migration
SELECT
    'routes' as table_name,
    COUNT(*) as total,
    COUNT(operator_id) as with_operator_id
FROM routes
UNION ALL
SELECT 'trips', COUNT(*), COUNT(operator_id) FROM trips
UNION ALL
SELECT 'bookings', COUNT(*), COUNT(operator_id) FROM bookings;

-- total should equal with_operator_id for each table

-- Check operator statistics view
SELECT * FROM operator_statistics;
```

**✅ Success Criteria:**
- operator_id added to 7 tables
- All existing records have operator_id = 1
- No NULL operator_ids

---

### 🟢 Migration 011: Fix Booking-Seats Relationship

**File:** `backend/migrations/011_fix_booking_seats_relationship.sql`

**What it does:**
- Creates `booking_seats` junction table
- Migrates existing seat_id from bookings → booking_seats
- Removes seat_id from bookings, adds num_seats
- Creates helper function `create_multi_seat_booking()`

**How to run:**

1. Execute in pgAdmin Query Tool
2. Migration automatically migrates existing booking data

**Verification:**
```sql
-- Check junction table created
SELECT COUNT(*) as booking_seat_records FROM booking_seats;

-- Should match number of bookings (one seat per booking initially)

-- Check bookings table structure changed
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'bookings'
ORDER BY ordinal_position;

-- Should NOT see seat_id, SHOULD see num_seats

-- Test the helper function exists
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_name = 'create_multi_seat_booking';

-- Should return 1 row

-- Test booking_details view
SELECT booking_reference, num_seats, seat_numbers, total_price
FROM booking_details
LIMIT 5;
```

**✅ Success Criteria:**
- booking_seats table created with data
- seat_id removed from bookings
- num_seats added to bookings
- Function create_multi_seat_booking() exists

---

### 🟢 Migration 012: Add Automatic Seat Generation

**File:** `backend/migrations/012_add_seat_generation_trigger.sql`

**What it does:**
- Adds seat_layout and total_seats columns to trips
- Adds seat_type, row_number, column_position to seats
- Creates trigger to auto-generate seats on trip INSERT
- Backfills seats for existing trips without seats

**How to run:**

1. Execute in pgAdmin Query Tool
2. **This may take 30-60 seconds** if you have many trips
3. Watch for backfill progress messages

**Verification:**
```sql
-- Check new trip columns
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'trips'
AND column_name IN ('seat_layout', 'total_seats', 'seats_generated')
ORDER BY column_name;

-- Should see all 3 columns

-- Check new seat columns
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'seats'
AND column_name IN ('seat_type', 'row_number', 'column_position')
ORDER BY column_name;

-- Should see all 3 columns

-- Check seats were generated for existing trips
SELECT
    t.id as trip_id,
    t.bus_number,
    t.seats_generated,
    COUNT(s.id) as seats_count
FROM trips t
LEFT JOIN seats s ON t.id = s.trip_id
GROUP BY t.id, t.bus_number, t.seats_generated
ORDER BY t.id;

-- seats_generated should be TRUE
-- seats_count should match total_seats

-- Test the trigger by creating a new trip
INSERT INTO trips (
    route_id,
    operator_id,
    departure_time,
    bus_number,
    total_seats,
    seat_layout
) VALUES (
    1,  -- use existing route_id
    1,  -- operator_id
    '2025-01-20 08:00:00',
    'TEST-BUS-001',
    40,
    '2x2'
);

-- Check if seats were auto-generated
SELECT COUNT(*) as seats_generated
FROM seats
WHERE trip_id = (SELECT id FROM trips WHERE bus_number = 'TEST-BUS-001');

-- Should return 40

-- Clean up test trip
DELETE FROM trips WHERE bus_number = 'TEST-BUS-001';
```

**✅ Success Criteria:**
- New columns added to trips and seats
- Trigger created
- Existing trips have seats backfilled
- Test trip auto-generates 40 seats

---

### 🟢 Migration 013: Fix User Roles Consistency

**File:** `backend/migrations/013_fix_user_roles_consistency.sql`

**What it does:**
- Creates `user_role_type` enum
- Migrates from user_type/role to role_type
- Drops old columns
- Creates user_permissions view
- Adds permission helper functions

**How to run:**

1. Execute in pgAdmin Query Tool
2. Migration automatically migrates existing user data

**Verification:**
```sql
-- Check enum type created
SELECT typname, enumlabel
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
WHERE typname = 'user_role_type'
ORDER BY enumlabel;

-- Should show: super_admin, operator_admin, operator_staff, agent, passenger

-- Check users table structure
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'users'
ORDER BY ordinal_position;

-- Should have role_type column
-- Should NOT have user_type or role columns

-- Check user distribution
SELECT role_type, COUNT(*) as count
FROM users
GROUP BY role_type
ORDER BY count DESC;

-- Check user_permissions view exists
SELECT * FROM user_permissions LIMIT 5;

-- Test permission function
SELECT user_has_permission(1, 'manage_bookings');

-- Should return TRUE or FALSE
```

**✅ Success Criteria:**
- user_role_type enum created
- role_type column added to users
- Old user_type and role columns dropped
- All users have valid role_type
- Permission functions working

---

## 🎯 Step 4: Verify Full Migration Success (15 minutes)

Run this comprehensive verification script:

```sql
-- ==================================================
-- COMPREHENSIVE VERIFICATION SCRIPT
-- Run this after all 5 migrations
-- ==================================================

BEGIN;

-- Test 1: Check all tables exist
SELECT
    'Tables Check' as test_name,
    COUNT(*) as found,
    12 as expected  -- operators, users, agents, routes, trips, seats, bookings, booking_seats, payments, agent_commissions, buses, agent_operators
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN (
    'operators', 'users', 'agents', 'routes', 'trips',
    'seats', 'bookings', 'booking_seats', 'payments',
    'agent_commissions', 'buses', 'agent_operators'
);

-- Test 2: Check operator_id in all core tables
SELECT
    'Multi-Tenancy Check' as test_name,
    COUNT(DISTINCT table_name) as tables_with_operator_id,
    7 as expected  -- routes, trips, seats, bookings, payments, users, agent_commissions
FROM information_schema.columns
WHERE column_name = 'operator_id'
AND table_name IN ('routes', 'trips', 'seats', 'bookings', 'payments', 'users', 'agent_commissions');

-- Test 3: Check operators seeded
SELECT
    'Operators Seeded' as test_name,
    COUNT(*) as found,
    4 as expected
FROM operators;

-- Test 4: Check booking_seats table
SELECT
    'Booking Seats Table' as test_name,
    COUNT(*) as booking_seat_records
FROM booking_seats;

-- Test 5: Check seats auto-generation
SELECT
    'Auto-Generated Seats' as test_name,
    COUNT(*) as trips_with_seats
FROM trips t
WHERE EXISTS (SELECT 1 FROM seats s WHERE s.trip_id = t.id);

-- Test 6: Check user roles
SELECT
    'User Roles' as test_name,
    COUNT(*) as users_with_role_type
FROM users
WHERE role_type IS NOT NULL;

-- Test 7: Check views created
SELECT
    'Views Created' as test_name,
    COUNT(*) as found,
    4 as expected  -- operator_statistics, booking_details, trip_seat_map, user_permissions
FROM information_schema.views
WHERE table_schema = 'public'
AND table_name IN ('operator_statistics', 'booking_details', 'trip_seat_map', 'user_permissions');

-- Test 8: Check functions created
SELECT
    'Functions Created' as test_name,
    COUNT(*) as found,
    7 as expected
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name IN (
    'create_multi_seat_booking',
    'get_booking_seats',
    'validate_booking_seats',
    'generate_seats_for_trip',
    'regenerate_trip_seats',
    'user_has_permission',
    'get_user_role_info'
);

ROLLBACK;  -- This was just a test, don't commit

-- ==================================================
-- SUMMARY REPORT
-- ==================================================

SELECT '===============================================' as summary;
SELECT 'MIGRATION VERIFICATION COMPLETE' as summary;
SELECT '===============================================' as summary;

SELECT
    CASE
        WHEN (SELECT COUNT(*) FROM operators) >= 4 THEN '✅'
        ELSE '❌'
    END || ' Operators: ' || (SELECT COUNT(*) FROM operators) || ' operators created' as check;

SELECT
    CASE
        WHEN (SELECT COUNT(DISTINCT table_name) FROM information_schema.columns WHERE column_name = 'operator_id') >= 7 THEN '✅'
        ELSE '❌'
    END || ' Multi-Tenancy: operator_id in ' || (SELECT COUNT(DISTINCT table_name) FROM information_schema.columns WHERE column_name = 'operator_id') || ' tables' as check;

SELECT
    CASE
        WHEN (SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name = 'booking_seats')) THEN '✅'
        ELSE '❌'
    END || ' Booking Seats: Junction table created' as check;

SELECT
    CASE
        WHEN (SELECT COUNT(*) FROM trips WHERE seats_generated = true) > 0 THEN '✅'
        ELSE '❌'
    END || ' Auto Seats: ' || (SELECT COUNT(*) FROM trips WHERE seats_generated = true) || ' trips with generated seats' as check;

SELECT
    CASE
        WHEN (SELECT COUNT(*) FROM users WHERE role_type IS NOT NULL) = (SELECT COUNT(*) FROM users) THEN '✅'
        ELSE '❌'
    END || ' User Roles: All users have role_type' as check;

SELECT '===============================================' as summary;
```

**Expected Output:**
```
✅ Operators: 4 operators created
✅ Multi-Tenancy: operator_id in 7 tables
✅ Booking Seats: Junction table created
✅ Auto Seats: X trips with generated seats
✅ User Roles: All users have role_type
```

---

## ⚠️ Troubleshooting Common Issues

### Issue 1: "relation operators already exists"
**Solution:** Migration 009 was already run. Skip to migration 010.

### Issue 2: "column operator_id already exists"
**Solution:** Day 9 migration was run. Skip migrations 009-010, start with 011.

### Issue 3: "syntax error near BEGIN"
**Solution:** Execute entire migration file at once, not line by line.

### Issue 4: Migration hangs/takes too long
**Cause:** Large dataset being migrated
**Solution:** Let it run (can take 5-10 minutes for 1000s of records)

### Issue 5: "NULL value in column operator_id"
**Cause:** Existing data not migrated
**Solution:** Run this fix:
```sql
-- Assign orphaned records to operator 1
UPDATE routes SET operator_id = 1 WHERE operator_id IS NULL;
UPDATE trips SET operator_id = 1 WHERE operator_id IS NULL;
UPDATE bookings SET operator_id = 1 WHERE operator_id IS NULL;
```

### Issue 6: "function create_multi_seat_booking does not exist"
**Cause:** Migration 011 failed partway
**Solution:** Re-run migration 011 (it's idempotent)

---

## 📝 Step 5: Document Migration Results (10 minutes)

Fill this checklist:

```
MIGRATION RESULTS CHECKLIST
Date: _______________
Database: busops_db
By: _______________

Pre-Migration:
[ ] Database backup created at: _______________
[ ] Backup file size: _______________ MB
[ ] Total routes before: _______________
[ ] Total bookings before: _______________

Migration Execution:
[ ] Migration 009: ✅ / ❌  Time: ___ minutes
[ ] Migration 010: ✅ / ❌  Time: ___ minutes
[ ] Migration 011: ✅ / ❌  Time: ___ minutes
[ ] Migration 012: ✅ / ❌  Time: ___ minutes
[ ] Migration 013: ✅ / ❌  Time: ___ minutes

Post-Migration:
[ ] All verification checks passed
[ ] 4 operators created
[ ] operator_id in 7 tables
[ ] booking_seats table has data
[ ] Seats auto-generated for trips
[ ] All users have role_type

Issues Encountered:
_______________________________________
_______________________________________

Notes:
_______________________________________
_______________________________________
```

---

## 🚀 Step 6: Update Backend Code (Next Task)

Once migrations are successful, proceed to update backend code:

**File:** `backend/server.js`

**Changes needed:**
1. Update JWT token to include `operator_id` and `role_type`
2. Integrate tenant middleware on all routes
3. Update booking endpoint to use `create_multi_seat_booking()`
4. Update authentication for `role_type` enum

**See:** `WEEK_1_BACKEND_UPDATES.md` (to be created next)

---

## 📞 Need Help?

### If migrations fail:
1. **Check error message** carefully
2. **Restore from backup** if needed:
   ```sql
   -- In pgAdmin: Right-click database → Restore
   -- Select your backup file
   ```
3. **Review migration file** for syntax errors
4. **Run verification queries** to see current state
5. **Contact team** with error details

### Common Questions:

**Q: Can I run migrations multiple times?**
A: Most are idempotent (safe to re-run), but check each migration's DO $$ blocks.

**Q: What if I have custom data that needs different operator assignments?**
A: Modify migration 010 before running to assign correct operator_id.

**Q: Can I rollback migrations?**
A: Yes, but complex. Better to restore from backup. See MIGRATION_GUIDE.md for rollback procedures.

---

## ✅ Success Criteria

You're ready for Week 2 when:
- [ ] All 5 migrations deployed successfully
- [ ] Verification script shows all ✅
- [ ] No NULL operator_ids
- [ ] Backend server starts without errors
- [ ] Can query operators, booking_seats, user_permissions tables

---

**Next:** Week 1 - Backend Code Updates
**File:** WEEK_1_BACKEND_UPDATES.md (create after migrations succeed)

---

**Created:** January 2025
**Status:** Ready to Execute
**Estimated Time:** 2-3 hours total
**Difficulty:** Medium (requires SQL knowledge)

**Good luck! 🚀 You're about to deploy the foundation for Phase 1!**
