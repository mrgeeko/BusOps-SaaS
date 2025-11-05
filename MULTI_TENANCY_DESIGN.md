# BusOps SaaS - Multi-Tenancy Design Document

**Date:** October 15, 2025
**Status:** Day 9 - Design Phase
**Priority:** CRITICAL

---

## 1. Overview

This document outlines the multi-tenancy architecture for BusOps, enabling multiple bus operators to use the same platform with complete data isolation and white-label branding.

### 1.1 Current State
- Single-tenant architecture
- No operator isolation
- No branding customization
- All data belongs to one entity

### 1.2 Target State
- Multi-tenant SaaS platform
- Complete data isolation between operators
- White-label branding per operator
- Subdomain-based routing (e.g., greenline.busops.app)

---

## 2. Database Schema Changes

### 2.1 New Table: `operators`

The central table for managing bus operator companies.

```sql
CREATE TABLE operators (
    id SERIAL PRIMARY KEY,

    -- Basic Info
    company_name VARCHAR(255) NOT NULL,
    subdomain VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'inactive')),

    -- Contact Info
    contact_name VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255) UNIQUE NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    address TEXT,

    -- Branding
    logo_url TEXT,
    primary_color VARCHAR(7) DEFAULT '#007bff',  -- Hex color
    secondary_color VARCHAR(7) DEFAULT '#6c757d',
    company_tagline VARCHAR(255),

    -- Business Info
    business_registration_no VARCHAR(100),
    tax_id VARCHAR(100),

    -- Subscription
    subscription_plan VARCHAR(50) DEFAULT 'trial' CHECK (subscription_plan IN ('trial', 'basic', 'premium', 'enterprise')),
    subscription_status VARCHAR(20) DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'suspended', 'cancelled')),
    subscription_start_date DATE,
    subscription_end_date DATE,

    -- Commission & Pricing
    platform_commission_percentage DECIMAL(5,2) DEFAULT 5.00,  -- BusOps commission
    agent_commission_percentage DECIMAL(5,2) DEFAULT 3.00,     -- Default agent commission

    -- Settings (JSONB for flexibility)
    settings JSONB DEFAULT '{
        "currency": "BDT",
        "timezone": "Asia/Dhaka",
        "language": "en",
        "sms_notifications": true,
        "email_notifications": true,
        "allow_cash_bookings": true,
        "require_passenger_id": false,
        "cancellation_allowed": true,
        "cancellation_hours_before": 24,
        "refund_percentage": 90
    }'::jsonb,

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    approved_by INTEGER REFERENCES users(id),  -- Super admin who approved
    approved_at TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_operators_subdomain ON operators(subdomain);
CREATE INDEX idx_operators_status ON operators(status);
CREATE INDEX idx_operators_subscription_status ON operators(subscription_status);
```

**Notes:**
- `subdomain` is unique and used for routing (e.g., "greenline" → greenline.busops.app)
- `status` tracks operator account status
- `settings` JSONB allows flexible configuration without schema changes
- Subscription tracking for billing purposes

---

### 2.2 Modified Tables: Add `operator_id`

All major tables need an `operator_id` foreign key to enable tenant isolation.

#### 2.2.1 Routes Table
```sql
ALTER TABLE routes
ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;

CREATE INDEX idx_routes_operator_id ON routes(operator_id);
```

#### 2.2.2 Trips Table
```sql
ALTER TABLE trips
ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;

CREATE INDEX idx_trips_operator_id ON trips(operator_id);
```

#### 2.2.3 Buses Table (NEW)
Create a buses table to track operator's fleet:

```sql
CREATE TABLE buses (
    id SERIAL PRIMARY KEY,
    operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

    -- Bus Details
    bus_number VARCHAR(50) NOT NULL,
    registration_no VARCHAR(50) UNIQUE NOT NULL,
    bus_type VARCHAR(50) NOT NULL CHECK (bus_type IN ('AC', 'Non-AC', 'AC Sleeper', 'AC Business')),

    -- Capacity
    total_seats INTEGER NOT NULL,
    seat_layout JSONB,  -- Store seat map configuration

    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'inactive')),

    -- Features
    amenities TEXT[],  -- {wifi, charging, tv, blanket, etc}

    -- GPS Tracking (for future)
    gps_device_id VARCHAR(100),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(operator_id, bus_number)
);

CREATE INDEX idx_buses_operator_id ON buses(operator_id);
CREATE INDEX idx_buses_status ON buses(status);
```

#### 2.2.4 Seats Table
```sql
ALTER TABLE seats
ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;

CREATE INDEX idx_seats_operator_id ON seats(operator_id);
```

#### 2.2.5 Bookings Table
```sql
ALTER TABLE bookings
ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;

CREATE INDEX idx_bookings_operator_id ON bookings(operator_id);
```

#### 2.2.6 Payments Table
```sql
ALTER TABLE payments
ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE CASCADE;

CREATE INDEX idx_payments_operator_id ON payments(operator_id);
```

#### 2.2.7 Users Table
Users can belong to one or more operators (for operator admins and agents):

```sql
ALTER TABLE users
ADD COLUMN operator_id INTEGER REFERENCES operators(id) ON DELETE SET NULL;

-- Add user types
ALTER TABLE users
ADD COLUMN user_type VARCHAR(50) DEFAULT 'passenger'
    CHECK (user_type IN ('super_admin', 'operator_admin', 'agent', 'passenger'));

CREATE INDEX idx_users_operator_id ON users(operator_id);
CREATE INDEX idx_users_user_type ON users(user_type);
```

**User Types:**
- `super_admin` - BusOps system admin (operator_id = NULL, can access all operators)
- `operator_admin` - Operator's admin (operator_id set, can only access their operator)
- `agent` - Sales agent (operator_id set or multi-operator via agent_operators table)
- `passenger` - Regular customer (operator_id = NULL, can book with any operator)

---

### 2.3 New Table: `agent_operators` (Many-to-Many)

Agents can represent multiple operators.

```sql
CREATE TABLE agent_operators (
    id SERIAL PRIMARY KEY,
    agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

    -- Commission for this agent-operator relationship
    commission_percentage DECIMAL(5,2) DEFAULT 3.00,

    -- Status
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'terminated')),

    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    approved_by INTEGER REFERENCES users(id),

    UNIQUE(agent_id, operator_id)
);

CREATE INDEX idx_agent_operators_agent_id ON agent_operators(agent_id);
CREATE INDEX idx_agent_operators_operator_id ON agent_operators(operator_id);
```

---

### 2.4 New Table: `agent_bookings`

Track bookings created by agents for commission calculation.

```sql
CREATE TABLE agent_bookings (
    id SERIAL PRIMARY KEY,
    booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,

    -- Commission
    commission_percentage DECIMAL(5,2) NOT NULL,
    commission_amount DECIMAL(10,2) NOT NULL,

    -- Payout tracking
    payout_status VARCHAR(20) DEFAULT 'pending' CHECK (payout_status IN ('pending', 'paid', 'cancelled')),
    payout_date DATE,
    payout_reference VARCHAR(100),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(booking_id)
);

CREATE INDEX idx_agent_bookings_agent_id ON agent_bookings(agent_id);
CREATE INDEX idx_agent_bookings_operator_id ON agent_bookings(operator_id);
CREATE INDEX idx_agent_bookings_payout_status ON agent_bookings(payout_status);
```

---

## 3. Tenant Isolation Strategy

### 3.1 Query-Level Isolation (Recommended)

All queries must filter by `operator_id` at the application level.

**Example: Get all trips for an operator**
```javascript
// BAD - No tenant isolation
const trips = await db.query('SELECT * FROM trips');

// GOOD - Tenant isolated
const trips = await db.query('SELECT * FROM trips WHERE operator_id = $1', [operatorId]);
```

**Middleware for automatic tenant detection:**
```javascript
// middleware/tenantMiddleware.js
function detectTenant(req, res, next) {
    // Option 1: Subdomain-based
    const subdomain = req.hostname.split('.')[0];

    // Option 2: Header-based (for API)
    const operatorHeader = req.headers['x-operator-id'];

    // Option 3: JWT token (for authenticated users)
    const token = req.headers.authorization;
    // Extract operator_id from token

    // Attach to request
    req.operatorId = operatorId;
    next();
}
```

### 3.2 Database-Level Isolation (Future Enhancement)

PostgreSQL Row-Level Security (RLS) for additional safety:

```sql
-- Enable RLS on all tenant tables
ALTER TABLE routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY routes_tenant_isolation ON routes
    USING (operator_id = current_setting('app.current_operator_id')::int);
```

For now, we'll use **query-level isolation** for simplicity.

---

## 4. API Changes

### 4.1 New Authentication Flow

**Super Admin:**
- Can access all operators
- JWT token includes: `{ user_id, role: 'super_admin', operator_id: null }`

**Operator Admin:**
- Can only access their operator
- JWT token includes: `{ user_id, role: 'operator_admin', operator_id: 123 }`

**Agent:**
- Can access multiple operators they represent
- JWT token includes: `{ user_id, role: 'agent', operator_ids: [123, 456] }`

**Passenger:**
- Can search/book with any operator
- JWT token includes: `{ user_id, role: 'passenger', operator_id: null }`

### 4.2 Middleware Updates

```javascript
// middleware/auth.js

// Existing: authenticateToken (verify JWT)
function authenticateToken(req, res, next) {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
}

// NEW: Enforce tenant isolation
function requireOperatorAccess(req, res, next) {
    const operatorId = parseInt(req.params.operator_id || req.body.operator_id);

    if (req.user.role === 'super_admin') {
        // Super admin can access all operators
        req.operatorId = operatorId;
        return next();
    }

    if (req.user.role === 'operator_admin') {
        // Operator admin can only access their operator
        if (req.user.operator_id !== operatorId) {
            return res.status(403).json({ error: 'Access denied to this operator' });
        }
        req.operatorId = operatorId;
        return next();
    }

    if (req.user.role === 'agent') {
        // Agent can only access operators they represent
        if (!req.user.operator_ids.includes(operatorId)) {
            return res.status(403).json({ error: 'Access denied to this operator' });
        }
        req.operatorId = operatorId;
        return next();
    }

    // Passengers don't need operator access restrictions
    req.operatorId = operatorId;
    next();
}
```

### 4.3 Updated Endpoints

All endpoints need operator_id filtering:

```javascript
// Example: Get trips for an operator
app.get('/api/trips', authenticateToken, async (req, res) => {
    const { operator_id } = req.query;

    let query = 'SELECT * FROM trips';
    let params = [];

    // If user is operator admin or agent, enforce their operator
    if (req.user.role === 'operator_admin') {
        query += ' WHERE operator_id = $1';
        params.push(req.user.operator_id);
    } else if (operator_id) {
        query += ' WHERE operator_id = $1';
        params.push(operator_id);
    }

    const result = await db.query(query, params);
    res.json({ success: true, trips: result.rows });
});
```

---

## 5. Frontend Changes

### 5.1 Subdomain Detection

```javascript
// app.js - Detect operator from subdomain
function detectOperator() {
    const hostname = window.location.hostname;

    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        // Development: Use demo operator
        return null;  // Show all operators
    }

    const parts = hostname.split('.');
    if (parts.length >= 3) {
        // Subdomain detected (e.g., greenline.busops.app)
        return parts[0];
    }

    // Main domain (busops.app) - Show all operators
    return null;
}

const currentOperatorSubdomain = detectOperator();
```

### 5.2 Dynamic Branding

```javascript
// Load operator branding
async function loadOperatorBranding(subdomain) {
    try {
        const response = await fetch(`${API_URL}/api/operators/by-subdomain/${subdomain}`);
        const data = await response.json();

        if (data.success) {
            const operator = data.operator;

            // Apply branding
            document.documentElement.style.setProperty('--primary-color', operator.primary_color);
            document.documentElement.style.setProperty('--secondary-color', operator.secondary_color);

            // Update logo
            if (operator.logo_url) {
                document.getElementById('logo').src = operator.logo_url;
            }

            // Update title
            document.title = `${operator.company_name} - Bus Tickets`;

            // Store operator ID
            window.currentOperatorId = operator.id;
        }
    } catch (error) {
        console.error('Failed to load operator branding:', error);
    }
}
```

### 5.3 Search Filtering

When user is on a subdomain, only show trips for that operator:

```javascript
async function searchTrips() {
    const params = new URLSearchParams({
        origin: document.getElementById('origin').value,
        destination: document.getElementById('destination').value,
        date: document.getElementById('date').value
    });

    // Add operator filter if on subdomain
    if (window.currentOperatorId) {
        params.append('operator_id', window.currentOperatorId);
    }

    const response = await fetch(`${API_URL}/api/trips/search?${params}`);
    // ...
}
```

---

## 6. Operator Onboarding Flow

### 6.1 Registration Page

Create `operator-registration.html`:

**Form Fields:**
1. Company Name
2. Subdomain (check availability in real-time)
3. Contact Name
4. Contact Email
5. Contact Phone
6. Address
7. Business Registration No
8. Logo Upload (optional)

### 6.2 Approval Workflow

1. Operator submits registration → status = 'pending'
2. Super admin reviews → approves or rejects
3. Approved → status = 'active', send credentials email
4. Operator can login and configure routes/trips

### 6.3 Operator Dashboard

Separate from system admin dashboard:

**Features:**
- View only their bookings/revenue
- Manage only their routes/trips
- View only their agents
- Cannot see other operators' data

---

## 7. Migration Strategy

### 7.1 Data Migration for Existing Data

Since we already have routes, trips, bookings in the database:

1. Create a default operator (e.g., "Demo Operator")
2. Update all existing records to reference this operator
3. Future operators will be added separately

```sql
-- Step 1: Create default operator
INSERT INTO operators (
    company_name,
    subdomain,
    status,
    contact_name,
    contact_email,
    contact_phone,
    subscription_status
) VALUES (
    'Demo Bus Operator',
    'demo',
    'active',
    'Admin',
    'admin@demo.com',
    '01700000000',
    'active'
) RETURNING id;

-- Step 2: Update existing records (assuming operator_id = 1)
UPDATE routes SET operator_id = 1;
UPDATE trips SET operator_id = 1;
UPDATE bookings SET operator_id = 1;
UPDATE payments SET operator_id = 1;
```

---

## 8. Testing Plan

### 8.1 Test Scenarios

1. **Create multiple operators**
   - Greenline (greenline.busops.app)
   - Shohagh (shohagh.busops.app)

2. **Create routes for each operator**
   - Ensure Greenline admin can't see Shohagh routes
   - Ensure Shohagh admin can't see Greenline routes

3. **Create bookings**
   - Book on greenline.busops.app → should only see Greenline trips
   - Book on shohagh.busops.app → should only see Shohagh trips

4. **Agent access**
   - Create agent for both operators
   - Agent should see trips from both operators

5. **Super admin access**
   - Super admin should see all operators, routes, trips

---

## 9. Security Considerations

### 9.1 Risks

1. **Tenant Data Leakage:** Operator A seeing Operator B's data
2. **Cross-Tenant Booking:** Booking seats from wrong operator
3. **Authorization Bypass:** Escalating privileges

### 9.2 Mitigations

1. ✅ **Always filter by operator_id** in queries
2. ✅ **Validate operator_id** in all API endpoints
3. ✅ **Use middleware** to enforce tenant isolation
4. ✅ **Audit logs** for cross-tenant access attempts
5. ⚠️ **Consider PostgreSQL RLS** for additional security layer (future)

---

## 10. Performance Considerations

### 10.1 Indexes

All `operator_id` columns must be indexed:

```sql
CREATE INDEX idx_routes_operator_id ON routes(operator_id);
CREATE INDEX idx_trips_operator_id ON trips(operator_id);
CREATE INDEX idx_bookings_operator_id ON bookings(operator_id);
```

### 10.2 Query Optimization

Composite indexes for common queries:

```sql
-- Trips search by operator and route
CREATE INDEX idx_trips_operator_route ON trips(operator_id, route_id);

-- Bookings by operator and status
CREATE INDEX idx_bookings_operator_status ON bookings(operator_id, booking_status);
```

---

## 11. Next Steps (Implementation Order)

### Day 9: Database Setup
1. ✅ Create this design document
2. ⏳ Create `operators` table
3. ⏳ Create `buses` table
4. ⏳ Create `agent_operators` table
5. ⏳ Create `agent_bookings` table
6. ⏳ Add `operator_id` to existing tables
7. ⏳ Create migration script
8. ⏳ Run migration and verify

### Day 10: Backend API
1. Update authentication middleware
2. Add tenant isolation middleware
3. Update all endpoints to filter by operator_id
4. Create operator registration endpoint
5. Create operator management endpoints (CRUD)

### Day 11: Frontend
1. Create operator registration page
2. Update search to filter by operator
3. Implement subdomain detection
4. Implement dynamic branding
5. Create operator dashboard

### Day 12: Testing
1. Test multi-operator scenarios
2. Security testing (try to access other operator's data)
3. Performance testing
4. Documentation

---

## 12. Estimated Effort

| Task | Time Estimate |
|------|---------------|
| Database schema design | 2 hours ✅ |
| Create migration script | 1 hour |
| Run migration | 30 minutes |
| Update backend auth | 2 hours |
| Update API endpoints (30+ endpoints) | 6 hours |
| Frontend subdomain detection | 1 hour |
| Frontend dynamic branding | 2 hours |
| Operator registration flow | 3 hours |
| Testing | 4 hours |
| **Total** | **~22 hours (3 days)** |

---

## 13. Success Criteria

Multi-tenancy is successful when:

✅ Multiple operators can register independently
✅ Each operator can only see their own data
✅ Subdomain routing works (greenline.busops.app shows only Greenline)
✅ Dynamic branding works (logo, colors change per operator)
✅ Agents can access multiple operators they represent
✅ Super admin can manage all operators
✅ No data leakage between operators (security tested)
✅ Performance is acceptable (<100ms query time)

---

**End of Multi-Tenancy Design Document**
