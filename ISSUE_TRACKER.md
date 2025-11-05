# BusOps SaaS - Issue Tracker & Action Plan
**Generated:** October 18, 2025
**Project Status:** 65% Complete
**Priority:** Fix Critical Issues → Build Core Features → Optimize

---

## 🔴 CRITICAL ISSUES (Fix Immediately)

### Issue #1: Multi-Tenancy Not Enforced
- **Priority:** P0 - CRITICAL
- **Status:** ⏳ In Progress
- **Severity:** Security Breach - Data Leakage Risk
- **Location:** `backend/server.js` (all routes)
- **Problem:**
  - Tenant middleware exists but NOT integrated into routes
  - All queries missing `operator_id` filter
  - JWT tokens don't include `operator_id`
  - Result: Operators can see each other's data
- **Action Required:**
  1. Apply `tenantMiddleware.detectOperator` to all routes
  2. Add `requireOperator` middleware to operator-specific endpoints
  3. Update all database queries to include `WHERE operator_id = $n`
  4. Update JWT payload to include `operator_id` and `role_type`
- **Files to Modify:**
  - `backend/server.js` (all route handlers)
  - `backend/middleware/tenant.js` (verify functionality)
- **Estimated Time:** 6-8 hours
- **Assigned To:** Developer
- **Blockers:** None
- **Test Plan:**
  - Create 2 test operators
  - Verify Operator A cannot see Operator B's routes/trips/bookings
  - Test subdomain routing (greenline.localhost, shyamoli.localhost)

---

### Issue #2: Pending Database Migrations
- **Priority:** P0 - CRITICAL
- **Status:** ⏳ Ready to Deploy
- **Severity:** Blocking Feature - Multi-Tenancy Foundation
- **Location:** `backend/migrations/009-013`
- **Problem:** 5 critical migrations not deployed
- **Migrations Pending:**
  1. ✅ `009_create_operators_table.sql` - Creates operators table
  2. ✅ `010_add_multi_tenancy.sql` - Adds operator_id to all tables
  3. ✅ `011_fix_booking_seats_relationship.sql` - Multi-seat bookings
  4. ✅ `012_add_seat_generation_trigger.sql` - Auto-generate seats
  5. ⚠️ `013_fix_user_roles_consistency_v3.sql` - User roles enum (3 versions exist!)
- **Action Required:**
  1. **FIRST:** Backup database: `pg_dump -U postgres -d busops_db > backup_$(date +%Y%m%d).sql`
  2. Delete duplicate migration 013 files (keep v3, delete v1 and v2)
  3. Deploy migrations in order:
     ```bash
     psql -U postgres -d busops_db -f backend/migrations/009_create_operators_table.sql
     psql -U postgres -d busops_db -f backend/migrations/010_add_multi_tenancy.sql
     psql -U postgres -d busops_db -f backend/migrations/011_fix_booking_seats_relationship.sql
     psql -U postgres -d busops_db -f backend/migrations/012_add_seat_generation_trigger.sql
     psql -U postgres -d busops_db -f backend/migrations/013_fix_user_roles_consistency_v3.sql
     ```
  4. Verify: `SELECT COUNT(*) FROM operators; -- Should return 4`
  5. Verify: `\d routes` should show `operator_id` column
- **Estimated Time:** 2 hours (including testing)
- **Assigned To:** Database Admin
- **Blockers:** MUST backup database first
- **Rollback Plan:** Restore from backup if any migration fails

---

### Issue #3: Exposed Credentials in .env File
- **Priority:** P0 - CRITICAL
- **Status:** ⏳ Not Started
- **Severity:** Security Breach - Production Risk
- **Location:** `backend/.env`
- **Problem:**
  - Database password in plain text: `DB_PASSWORD=Rafi6961.`
  - Weak JWT secret: `busops_super_secret_key_2025_change_in_production`
  - Hardcoded local file paths: `FRONTEND_URL=file:///C:/Users/...`
  - File is likely committed to Git (security risk)
- **Action Required:**
  1. Add `.env` to `.gitignore` immediately
  2. Remove `.env` from Git history:
     ```bash
     git filter-branch --force --index-filter "git rm --cached --ignore-unmatch backend/.env" --prune-empty --tag-name-filter cat -- --all
     ```
  3. Generate strong JWT secret (64+ characters):
     ```bash
     node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
     ```
  4. Create `.env.example` with placeholder values
  5. Update deployment documentation with environment variable setup
  6. For production: Use environment variables from hosting platform (Railway, Heroku, etc.)
- **Files to Create/Modify:**
  - Add to `.gitignore`: `backend/.env`
  - Create: `backend/.env.example`
  - Update: `DEPLOYMENT.md` with env var instructions
- **Estimated Time:** 1 hour
- **Assigned To:** DevOps
- **Blockers:** None

---

### Issue #4: Missing Demo Pages (Broken Primary CTA)
- **Priority:** P0 - CRITICAL
- **Status:** ⏳ In Progress
- **Severity:** UX Blocker - All CTAs Lead to 404
- **Location:** `frontend/demo.html` (doesn't exist)
- **Problem:**
  - Landing page has "See Live Demo" button everywhere
  - All buttons link to `demo.html` which doesn't exist
  - Primary conversion path is broken
- **Action Required:**
  1. Build `demo.html` - Demo perspective selector page
  2. Build `demo-admin.html` - Admin dashboard demo
  3. Build `demo-agent.html` - Agent portal demo
  4. Build `demo-passenger.html` - Passenger booking demo
  5. Populate demo data (script: `populate-demo-data.js`)
- **Reference:** See `DEMO_FUNCTIONALITY_GUIDE.md` for specifications
- **Estimated Time:** 12-16 hours (all 4 demo pages)
- **Assigned To:** Frontend Developer
- **Blockers:** None (can use mock data initially)

---

### Issue #5: Duplicate Migration Files
- **Priority:** P1 - HIGH
- **Status:** ⏳ Not Started
- **Severity:** Deployment Confusion
- **Location:** `backend/migrations/`
- **Problem:** 3 versions of migration 013 exist
- **Files:**
  - `013_fix_user_roles_consistency.sql`
  - `013_fix_user_roles_consistency_v2.sql`
  - `013_fix_user_roles_consistency_v3.sql`
- **Action Required:**
  1. Review all 3 versions and determine which is correct (likely v3)
  2. Delete v1 and v2
  3. Rename v3 to `013_fix_user_roles_consistency.sql`
  4. Update `MIGRATION_STATUS.md` to reflect final version
- **Estimated Time:** 30 minutes
- **Assigned To:** Database Admin
- **Blockers:** None

---

## 🟠 HIGH PRIORITY ISSUES (Fix This Week)

### Issue #6: Monolithic server.js File
- **Priority:** P1 - HIGH
- **Status:** ⏳ Not Started
- **Severity:** Code Maintainability
- **Location:** `backend/server.js` (4155 lines)
- **Problem:** All routes in one massive file
- **Action Required:** Refactor into modules
  ```
  backend/
  ├── routes/
  │   ├── auth.js          (register, login, profile)
  │   ├── bookings.js      (create, cancel, list)
  │   ├── agents.js        (register, approve, earnings)
  │   ├── operators.js     (signup, settings)
  │   ├── trips.js         (search, create, list)
  │   ├── routes.js        (create, update, delete)
  │   └── payments.js      (init, success, fail, ipn)
  ├── controllers/         (business logic)
  ├── services/            (reusable services)
  └── middleware/          (existing tenant.js)
  ```
- **Estimated Time:** 8-10 hours
- **Benefits:**
  - Easier to test individual modules
  - Easier for multiple devs to work on codebase
  - Better code organization

---

### Issue #7: Zero Test Coverage
- **Priority:** P1 - HIGH
- **Status:** ⏳ Not Started
- **Severity:** Quality Assurance - No Confidence in Changes
- **Problem:** No unit tests, integration tests, or E2E tests
- **Action Required:**
  1. Set up testing framework (Jest + Supertest)
  2. Write integration tests for critical endpoints:
     - Auth (register, login)
     - Bookings (create, cancel)
     - Multi-tenancy isolation
     - Payment flows
  3. Set up test database (separate from dev)
  4. Add test scripts to `package.json`
  5. Aim for 60%+ coverage initially
- **Estimated Time:** 16-20 hours
- **Dependencies:**
  ```bash
  npm install --save-dev jest supertest @types/jest
  ```
- **Example Test:**
  ```javascript
  describe('Multi-Tenancy Isolation', () => {
    it('should not allow Operator A to see Operator B routes', async () => {
      // Create 2 operators
      // Create routes for each
      // Login as Operator A
      // Try to fetch Operator B routes
      // Expect: empty array or 403 error
    });
  });
  ```

---

### Issue #8: Missing Admin & Agent Dashboards
- **Priority:** P1 - HIGH
- **Status:** ⏳ Not Started
- **Severity:** Feature Gap - 0% Core UI Built
- **Problem:** No admin or agent interfaces
- **Pages Needed:**
  1. **Admin Dashboard:** `admin-dashboard.html`
     - Revenue cards, booking stats, charts
     - Recent bookings table
  2. **Admin Routes:** `admin-routes.html`
     - Create/edit routes
     - List all routes
  3. **Admin Trips:** `admin-trips.html`
     - Create trips with auto-seat generation
     - View seat maps
  4. **Admin Agents:** `admin-agents.html`
     - Agent approval queue
     - Agent list with commission rates
  5. **Agent Dashboard:** `agent-dashboard.html`
     - Earnings summary, today's bookings
  6. **Agent Booking:** `agent-booking.html`
     - Trip search, seat selection, passenger details
- **Estimated Time:** 40-50 hours (all pages)
- **Priority Order:**
  1. Admin Dashboard (most critical)
  2. Agent Booking Interface
  3. Admin Route/Trip Management
  4. Agent Dashboard

---

### Issue #9: No CI/CD Pipeline
- **Priority:** P2 - MEDIUM
- **Status:** ⏳ Not Started
- **Severity:** DevOps - Manual Deployment Risk
- **Action Required:**
  1. Create `.github/workflows/test.yml`
  2. Run tests on every PR
  3. Deploy to staging on merge to `develop`
  4. Deploy to production on merge to `main`
- **Example GitHub Actions Workflow:**
  ```yaml
  name: Test & Deploy
  on: [push, pull_request]
  jobs:
    test:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v3
        - uses: actions/setup-node@v3
        - run: cd backend && npm install
        - run: cd backend && npm test
    deploy:
      needs: test
      if: github.ref == 'refs/heads/main'
      runs-on: ubuntu-latest
      steps:
        - name: Deploy to Railway
          run: # deployment script
  ```
- **Estimated Time:** 4-6 hours

---

### Issue #10: Payment Integration Incomplete
- **Priority:** P2 - MEDIUM
- **Status:** ⏳ Partially Complete
- **Severity:** Feature Gap
- **Location:** `backend/server.js` (payment endpoints)
- **Problem:**
  - SSL Commerz integration exists but not tested with real credentials
  - bKash/Nagad direct integration missing
  - No payment UI (success/failure pages)
- **Action Required:**
  1. Get SSL Commerz live credentials
  2. Test payment flow end-to-end
  3. Build payment UI:
     - `payment-success.html`
     - `payment-failed.html`
     - `payment-cancel.html`
  4. Add payment retry logic
  5. Add refund endpoints
- **Estimated Time:** 8-10 hours

---

## 🟡 MEDIUM PRIORITY ISSUES (Fix This Month)

### Issue #11: Database Connection Pool Not Optimized
- **Priority:** P2 - MEDIUM
- **Location:** `backend/db.js`
- **Action Required:**
  ```javascript
  const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    max: 20,                      // Max connections
    idleTimeoutMillis: 30000,     // Close idle after 30s
    connectionTimeoutMillis: 2000, // Timeout after 2s
  });
  ```

---

### Issue #12: No Error Monitoring
- **Priority:** P2 - MEDIUM
- **Action:** Integrate Sentry or Rollbar
- **Estimated Time:** 2 hours

---

### Issue #13: No Database Backups
- **Priority:** P2 - MEDIUM
- **Action:** Set up daily automated backups
- **Script:**
  ```bash
  #!/bin/bash
  pg_dump -U postgres -d busops_db > backups/backup_$(date +%Y%m%d_%H%M%S).sql
  # Keep last 30 days
  find backups/ -name "*.sql" -mtime +30 -delete
  ```

---

### Issue #14: PWA Service Worker Missing
- **Priority:** P3 - LOW
- **Location:** `frontend/manifest.json` exists but no service worker
- **Action:** Create `sw.js` for offline support
- **Estimated Time:** 3-4 hours

---

### Issue #15: No Email Service
- **Priority:** P3 - LOW
- **Action:** Integrate NodeMailer or SendGrid
- **Estimated Time:** 2-3 hours

---

## 🟢 LOW PRIORITY ISSUES (Future Improvements)

### Issue #16: No API Documentation
- **Priority:** P3 - LOW
- **Action:** Add Swagger UI at `/api-docs`

### Issue #17: Hardcoded Configuration Values
- **Priority:** P3 - LOW
- **Action:** Extract to `config.js`

### Issue #18: No Request ID Tracking
- **Priority:** P3 - LOW
- **Action:** Add UUID to each request for tracing

### Issue #19: Unused `nul` File in Root
- **Priority:** P4 - TRIVIAL
- **Action:** Delete the file

---

## 📋 SPRINT PLAN

### **Week 1: Critical Fixes (This Week)**
- [ ] Issue #3: Secure .env file (1 hour)
- [ ] Issue #5: Delete duplicate migrations (30 min)
- [ ] Issue #2: Deploy migrations 009-013 (2 hours)
- [ ] Issue #1: Integrate tenant middleware (8 hours)
- [ ] Issue #4: Build demo.html page (4 hours)
- **Total:** ~15 hours

### **Week 2: High Priority Features**
- [ ] Issue #6: Refactor server.js (10 hours)
- [ ] Issue #7: Add test suite (20 hours)
- [ ] Issue #8: Build admin dashboard (15 hours)
- **Total:** ~45 hours

### **Week 3-4: Complete Core Features**
- [ ] Issue #8: Build agent portal (20 hours)
- [ ] Issue #8: Build remaining admin pages (10 hours)
- [ ] Issue #10: Complete payment integration (10 hours)
- [ ] Issue #9: Set up CI/CD (6 hours)
- **Total:** ~46 hours

### **Month 2: Optimization & Polish**
- [ ] Issues #11-15: Medium priority fixes (20 hours)
- [ ] Performance testing & optimization (15 hours)
- [ ] Security audit (10 hours)
- [ ] User acceptance testing (10 hours)
- **Total:** ~55 hours

---

## 🎯 SUCCESS METRICS

### **Sprint 1 Complete When:**
- ✅ All migrations deployed successfully
- ✅ Multi-tenancy enforced (operators isolated)
- ✅ Demo page functional
- ✅ No exposed credentials

### **MVP Ready When:**
- ✅ Admin dashboard functional
- ✅ Agent booking interface working
- ✅ Payment flow tested end-to-end
- ✅ Test coverage >60%
- ✅ CI/CD pipeline deployed

### **Production Ready When:**
- ✅ All critical + high priority issues resolved
- ✅ Security audit passed
- ✅ Performance tested (1000+ concurrent users)
- ✅ Database backups automated
- ✅ Monitoring & alerts set up

---

## 📊 PROGRESS TRACKER

| Category | Total Issues | Resolved | In Progress | Pending |
|----------|--------------|----------|-------------|---------|
| Critical | 5 | 0 | 2 | 3 |
| High | 5 | 0 | 0 | 5 |
| Medium | 5 | 0 | 0 | 5 |
| Low | 4 | 0 | 0 | 4 |
| **TOTAL** | **19** | **0** | **2** | **17** |

**Overall Completion:** 0% issues resolved
**Project Completion:** 65% features built
**Time to MVP:** 4-6 weeks (with focused development)

---

## 🚨 BLOCKERS & RISKS

### Current Blockers:
1. **None** - All tasks can proceed in parallel

### Risks:
1. **Database Migration Failure** - Mitigation: Backup before migration
2. **Multi-Tenancy Integration Breaking Changes** - Mitigation: Thorough testing with 2+ operators
3. **Payment Gateway Approval Delays** - Mitigation: Use sandbox for testing

---

## 📞 ESCALATION PATH

- **P0 Critical Issues:** Notify immediately, fix within 24 hours
- **P1 High Priority:** Fix within 1 week
- **P2 Medium Priority:** Fix within 1 month
- **P3 Low Priority:** Fix when capacity available

---

**Last Updated:** October 18, 2025
**Next Review:** October 25, 2025
**Maintained By:** Development Team
