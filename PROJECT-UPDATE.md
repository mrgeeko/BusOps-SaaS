```# Bus Fleet Management & Ticketing SaaS - API Design & Database Schema Guide

## 1. Database Architecture Overview

### 1.1 Multi-Tenant Strategy

**Approach**: Shared Database with Separate Schemas
- Each tenant (bus company) gets their own PostgreSQL schema
- Master database holds platform-level data
- Tenant isolation through schema separation
- Connection pooling optimized per tenant

**Database Structure**:
```
Master Database (saas_platform)
├── public schema (SaaS platform data)
├── tenant_001 schema (Bus Company 1)
├── tenant_002 schema (Bus Company 2)
└── tenant_n schema (Bus Company N)
```

### 1.2 User Roles Hierarchy

**System Users (5 Role Types)**:
1. **SaaS Owner** - Platform administrator
2. **Bus Owner/Operations Manager** - Company owner/admin with full operational control
3. **Counter Staff** - Ticketing & bookings
4. **Driver/Conductor** - Vehicle operation, ticket validation, and cash collection
5. **Passenger** - End customer

---

## 2. Entity Relationship Diagram (ERD)

### 2.1 Master Database Entities

```
┌─────────────────────────────────────────────────────────────┐
│                     MASTER DATABASE                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────┐        ┌──────────────┐                  │
│  │   Tenants   │────────│ Subscriptions │                  │
│  └─────────────┘        └──────────────┘                  │
│         │                                                   │
│         ├────────┬──────────┬──────────┐                  │
│         ▼        ▼          ▼          ▼                  │
│  ┌──────────┐ ┌────────┐ ┌──────┐ ┌─────────┐            │
│  │ Invoices │ │ Usage  │ │Audits│ │Settings │            │
│  └──────────┘ └────────┘ └──────┘ └─────────┘            │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Tenant Database Entities - Core Operations

```
┌─────────────────────────────────────────────────────────────────────┐
│                    TENANT SCHEMA - OPERATIONS                       │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│     ┌─────────┐                            ┌─────────┐             │
│     │  Users  │                            │  Buses  │             │
│     └────┬────┘                            └────┬────┘             │
│          │                                       │                   │
│          ▼                                       ▼                   │
│     ┌─────────┐      ┌──────────┐      ┌──────────────┐          │
│     │  Roles  │      │ Drivers  │      │GPS_Tracking  │          │
│     └─────────┘      └─────┬────┘      └──────┬───────┘          │
│                            │                   │                    │
│                            ▼                   ▼                    │
│                      ┌──────────┐      ┌──────────────┐           │
│                      │Conductors│      │   GPS_Logs   │           │
│                      └─────┬────┘      └──────────────┘           │
│                            │                                        │
│     ┌─────────┐           │            ┌─────────────┐            │
│     │ Routes  │───────────┴───────────►│    Trips    │            │
│     └────┬────┘                        └──────┬──────┘            │
│          │                                     │                    │
│          ▼                                     ▼                    │
│     ┌─────────────┐                    ┌─────────────┐            │
│     │Route_Stops  │                    │ Trip_Staff  │            │
│     └─────────────┘                    └─────────────┘            │
│          │                                                          │
│          ▼                                                          │
│     ┌─────────────┐     ┌──────────────┐     ┌──────────┐        │
│     │  Schedules  │     │ Maintenance  │────►│ Expenses │        │
│     └─────────────┘     └──────────────┘     └──────────┘        │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.3 Tenant Database Entities - Ticketing System

```
┌─────────────────────────────────────────────────────────────────────┐
│                    TENANT SCHEMA - TICKETING                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│     ┌─────────────┐                        ┌─────────────┐        │
│     │ Passengers  │                        │Fare_Rules   │        │
│     └──────┬──────┘                        └──────┬──────┘        │
│            │                                       │                │
│            ▼                                       ▼                │
│     ┌─────────────┐         ┌──────────┐  ┌─────────────┐        │
│     │   Bookings  │────────►│ Tickets  │  │Pricing_Tiers│        │
│     └──────┬──────┘         └────┬─────┘  └─────────────┘        │
│            │                      │                                 │
│            ▼                      ▼                                 │
│     ┌──────────────┐      ┌──────────────┐                       │
│     │Booking_Seats │      │Ticket_Scans  │                       │
│     └──────────────┘      └──────────────┘                       │
│            │                      ▲                                 │
│            │                      │                                 │
│            │               ┌──────────────┐                       │
│            │               │  Conductors  │                       │
│            │               └──────────────┘                       │
│            ▼                                                        │
│     ┌──────────────┐      ┌──────────────┐   ┌──────────┐       │
│     │   Payments   │◄─────│ Transactions │──►│ Counters │       │
│     └──────────────┘      └──────────────┘   └──────────┘       │
│            │                      │                ▲                │
│            ▼                      ▼                │                │
│     ┌──────────────┐      ┌──────────────┐       │               │
│     │   Refunds    │      │Counter_Shifts│───────┘               │
│     └──────────────┘      └──────────────┘                       │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.4 Key Relationships

#### User Role Relationships
- **Users → Roles**: Many-to-One (each user has one primary role)
- **Drivers → Users**: One-to-One (driver is a user)
- **Conductors → Users**: One-to-One (conductor is a user)
- **Counter Staff → Users**: Identified by role in Users table
- **Passengers**: Separate entity (customers, not system users)

#### Operational Relationships
- **Buses → GPS_Tracking**: One-to-One (current position)
- **Buses → GPS_Logs**: One-to-Many (historical positions)
- **Routes → Schedules**: One-to-Many
- **Schedules → Trips**: One-to-Many
- **Trips → Trip_Staff**: One-to-Many (driver & conductor assignments)
- **Drivers → Trip_Staff**: One-to-Many
- **Conductors → Trip_Staff**: One-to-Many
- **Trips → Bookings**: One-to-Many

#### Ticketing Relationships
- **Passengers → Bookings**: One-to-Many
- **Bookings → Tickets**: One-to-Many
- **Bookings → Booking_Seats**: One-to-Many
- **Tickets → Ticket_Scans**: One-to-Many (boarding validations)
- **Conductors → Ticket_Scans**: One-to-Many
- **Counter_Shifts → Transactions**: One-to-Many
- **Payments → Refunds**: One-to-One (optional)

---

## 3. Core Database Tables

### 3.1 Master Database Tables

#### Tenants
```
tenants
├── id (UUID, PK)
├── company_name (VARCHAR)
├── schema_name (VARCHAR, UNIQUE)
├── subdomain (VARCHAR, UNIQUE)
├── contact_email (VARCHAR)
├── contact_phone (VARCHAR)
├── subscription_plan (ENUM: trial/starter/professional/enterprise)
├── subscription_status (ENUM: active/suspended/cancelled)
├── max_buses_allowed (INT)
├── max_users_allowed (INT)
├── features (JSONB) - feature flags
├── commission_percentage (DECIMAL)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

### 3.2 Tenant Schema Tables - User Management
#### Pending_Dues
```
pending_dues
├── id (UUID, PK)
├── trip_id (UUID, FK)
├── staff_id (UUID, FK) - references driver_conductor
├── due_type (ENUM: cash_collection/fuel_advance/expense_reimbursement)
├── due_amount (DECIMAL)
├── collected_amount (DECIMAL)
├── pending_amount (DECIMAL)
├── due_date (DATE)
├── status (ENUM: pending/partial/settled)
├── settled_date (TIMESTAMP)
├── notes (TEXT)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### Cash_Settlements
```
cash_settlements
├── id (UUID, PK)
├── staff_id (UUID, FK) - references driver_conductor
├── settlement_date (DATE)
├── opening_balance (DECIMAL)
├── total_collected (DECIMAL) - from ticket sales
├── total_expenses (DECIMAL) - fuel, toll, etc.
├── cash_to_handover (DECIMAL)
├── actual_handover (DECIMAL)
├── discrepancy (DECIMAL)
├── settlement_status (ENUM: pending/completed/disputed)
├── settled_by (UUID, FK) - bus owner/ops manager
├── settlement_time (TIMESTAMP)
├── notes (TEXT)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
#### Users
```
users
├── id (UUID, PK)
├── email (VARCHAR, UNIQUE)
├── phone (VARCHAR)
├── password_hash (VARCHAR)
├── full_name (VARCHAR)
├── role (ENUM: bus_owner/counter_staff/driver_conductor)
├── employee_id (VARCHAR, UNIQUE) - for staff
├── counter_id (UUID, FK, NULL) - for counter staff
├── is_active (BOOLEAN)
├── permissions (JSONB) - granular permissions
├── device_token (VARCHAR) - for mobile app push notifications
├── last_login_at (TIMESTAMP)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### Driver_Conductor (Combined Staff)
```
driver_conductor
├── id (UUID, PK)
├── user_id (UUID, FK, UNIQUE) - links to users table
├── license_number (VARCHAR, UNIQUE)
├── license_expiry (DATE)
├── license_type (VARCHAR) - heavy/medium
├── employee_code (VARCHAR, UNIQUE)
├── experience_years (INT)
├── rating (DECIMAL) - average rating
├── total_trips (INT)
├── current_status (ENUM: available/on-duty/on-leave/suspended)
├── can_drive (BOOLEAN) - true if licensed to drive
├── can_conduct (BOOLEAN) - true if can handle conductor duties
├── emergency_contact (VARCHAR)
├── blood_group (VARCHAR)
├── medical_certificate_expiry (DATE)
├── joining_date (DATE)
├── address (TEXT)
├── cash_in_hand (DECIMAL) - current cash balance
├── last_settlement_date (TIMESTAMP)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

### 3.3 Tenant Schema Tables - Fleet & Operations

#### Buses
```
buses
├── id (UUID, PK)
├── registration_no (VARCHAR, UNIQUE)
├── model (VARCHAR)
├── manufacturer (VARCHAR)
├── year_of_manufacture (INT)
├── seating_capacity (INT)
├── seat_layout (JSONB) - detailed seat configuration
├── bus_type (ENUM: ac/non-ac/sleeper/semi-sleeper/volvo)
├── amenities (JSONB) - wifi, charging, entertainment
├── fuel_type (ENUM: diesel/cng/electric)
├── current_status (ENUM: active/maintenance/idle/on-trip)
├── gps_device_id (VARCHAR, UNIQUE)
├── last_maintenance_date (DATE)
├── insurance_expiry (DATE)
├── fitness_expiry (DATE)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### GPS_Tracking (Current Position)
```
gps_tracking
├── id (UUID, PK)
├── bus_id (UUID, FK, UNIQUE)
├── latitude (DECIMAL)
├── longitude (DECIMAL)
├── speed (DECIMAL) - km/h
├── heading (INT) - degrees
├── altitude (DECIMAL)
├── accuracy (DECIMAL) - meters
├── engine_status (BOOLEAN)
├── fuel_level (DECIMAL) - percentage
├── odometer_reading (DECIMAL)
├── last_updated_at (TIMESTAMP)
├── is_online (BOOLEAN)
└── battery_level (INT) - GPS device battery
```

#### Routes
```
routes
├── id (UUID, PK)
├── route_code (VARCHAR, UNIQUE)
├── route_name (VARCHAR)
├── origin (VARCHAR)
├── destination (VARCHAR)
├── via_cities (JSONB) - major cities on route
├── distance_km (DECIMAL)
├── estimated_duration_minutes (INT)
├── base_fare (DECIMAL)
├── fare_per_km (DECIMAL)
├── is_active (BOOLEAN)
├── route_type (ENUM: regular/express/luxury)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### Trips
```
trips
├── id (UUID, PK)
├── schedule_id (UUID, FK)
├── route_id (UUID, FK)
├── bus_id (UUID, FK)
├── trip_date (DATE)
├── scheduled_departure (TIMESTAMP)
├── scheduled_arrival (TIMESTAMP)
├── actual_departure (TIMESTAMP)
├── actual_arrival (TIMESTAMP)
├── trip_status (ENUM: scheduled/boarding/departed/in-transit/arrived/cancelled)
├── total_seats (INT)
├── available_seats (INT)
├── booked_seats (INT)
├── fare_multiplier (DECIMAL) - dynamic pricing
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### Trip_Staff (Staff Assignment)
```
trip_staff
├── id (UUID, PK)
├── trip_id (UUID, FK)
├── staff_id (UUID, FK) - references driver_conductor
├── role (ENUM: driver/conductor/driver_conductor)
├── check_in_time (TIMESTAMP)
├── check_out_time (TIMESTAMP)
├── status (ENUM: assigned/checked-in/on-duty/completed)
├── cash_collected (DECIMAL) - total cash collected during trip
├── tickets_sold (INT) - onboard tickets sold
├── tickets_validated (INT) - tickets scanned/validated
├── fuel_expense (DECIMAL)
├── toll_expense (DECIMAL)
├── other_expense (DECIMAL)
├── cash_handover_amount (DECIMAL)
├── cash_handover_time (TIMESTAMP)
├── overtime_hours (DECIMAL)
├── allowances (DECIMAL)
├── notes (TEXT)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

### 3.4 Tenant Schema Tables - Passenger & Ticketing

#### Passengers (End Customers)
```
passengers
├── id (UUID, PK)
├── mobile_number (VARCHAR, UNIQUE)
├── email (VARCHAR)
├── full_name (VARCHAR)
├── date_of_birth (DATE)
├── gender (ENUM: male/female/other)
├── id_type (ENUM: nid/passport/birth-cert)
├── id_number (VARCHAR)
├── emergency_contact (VARCHAR)
├── is_verified (BOOLEAN)
├── loyalty_points (INT)
├── customer_category (ENUM: regular/silver/gold/platinum)
├── total_trips (INT)
├── preferences (JSONB) - seat preferences, etc.
├── registered_via (ENUM: web/app/counter)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### Bookings
```
bookings
├── id (UUID, PK)
├── booking_ref (VARCHAR, UNIQUE) - 6-char reference
├── trip_id (UUID, FK)
├── passenger_id (UUID, FK)
├── boarding_point_id (UUID, FK) - references route_stops
├── dropping_point_id (UUID, FK) - references route_stops
├── booking_source (ENUM: online/counter/agent/phone)
├── booking_status (ENUM: pending/confirmed/cancelled/no-show/completed)
├── total_seats (INT)
├── base_amount (DECIMAL)
├── discount_amount (DECIMAL)
├── tax_amount (DECIMAL)
├── service_charge (DECIMAL)
├── total_amount (DECIMAL)
├── currency (VARCHAR) - BDT
├── payment_status (ENUM: pending/partial/paid/refunded)
├── booked_by_user_id (UUID, FK) - counter staff who made booking
├── counter_id (UUID, FK, NULL)
├── notes (TEXT)
├── created_at (TIMESTAMP)
└── updated_at (TIMESTAMP)
```

#### Tickets
```
tickets
├── id (UUID, PK)
├── ticket_number (VARCHAR, UNIQUE)
├── booking_id (UUID, FK)
├── booking_seat_id (UUID, FK)
├── qr_code (TEXT) - encrypted ticket data
├── barcode (VARCHAR)
├── ticket_status (ENUM: active/used/cancelled/expired)
├── boarding_status (ENUM: not-boarded/boarded/no-show)
├── printed_at (TIMESTAMP)
├── printed_by (UUID, FK) - user_id
└── created_at (TIMESTAMP)
```

#### Ticket_Scans (Staff Validation)
```
ticket_scans
├── id (UUID, PK)
├── ticket_id (UUID, FK)
├── staff_id (UUID, FK) - references driver_conductor
├── scan_type (ENUM: boarding/verification/inspection)
├── scan_location (VARCHAR)
├── latitude (DECIMAL)
├── longitude (DECIMAL)
├── scan_time (TIMESTAMP)
├── scan_result (ENUM: valid/invalid/expired/already-used)
├── notes (TEXT)
└── created_at (TIMESTAMP)
```

#### Counters
```
counters
├── id (UUID, PK)
├── counter_name (VARCHAR)
├── counter_code (VARCHAR, UNIQUE)
├── location_address (TEXT)
├── city (VARCHAR)
├── latitude (DECIMAL)
├── longitude (DECIMAL)
├── contact_number (VARCHAR)
├── opening_time (TIME)
├── closing_time (TIME)
├── is_active (BOOLEAN)
├── cash_limit (DECIMAL)
└── created_at (TIMESTAMP)
```

#### Counter_Shifts
```
counter_shifts
├── id (UUID, PK)
├── counter_id (UUID, FK)
├── user_id (UUID, FK) - counter staff
├── shift_date (DATE)
├── shift_start_time (TIMESTAMP)
├── shift_end_time (TIMESTAMP)
├── opening_balance (DECIMAL)
├── closing_balance (DECIMAL)
├── total_sales (DECIMAL)
├── total_refunds (DECIMAL)
├── cash_collected (DECIMAL)
├── digital_collected (DECIMAL)
├── status (ENUM: open/closed/reconciled)
├── reconciled_by (UUID, FK) - operations manager
├── notes (TEXT)
└── created_at (TIMESTAMP)
```

---

## 4. API Design

### 4.1 API Architecture Principles

- **RESTful Design**: Follow REST conventions for resource endpoints
- **GraphQL Support**: Complex queries for reporting and analytics
- **Versioning**: URL path versioning (e.g., /api/v1/)
- **Authentication**: JWT with refresh tokens and role-based access
- **Rate Limiting**: Per tenant and per endpoint
- **Real-time Updates**: WebSocket for GPS tracking and notifications

### 4.2 Authentication & Authorization

```
POST /api/v1/auth/login
POST /api/v1/auth/refresh
POST /api/v1/auth/logout
POST /api/v1/auth/forgot-password
POST /api/v1/auth/reset-password
GET  /api/v1/auth/verify-token
```

**JWT Token Structure**:
```json
{
  "user_id": "uuid",
  "tenant_id": "uuid",
  "role": "saas_owner|bus_owner|counter_staff|driver_conductor",
  "permissions": ["booking.create", "trip.start", "ticket.validate", "cash.collect"],
  "counter_id": "uuid", // for counter staff
  "can_drive": true, // for driver_conductor role
  "can_conduct": true, // for driver_conductor role
  "exp": 1234567890
}
```

### 4.3 Role-Specific API Endpoints

#### SaaS Owner APIs
```
# Tenant Management
GET    /api/v1/admin/tenants
POST   /api/v1/admin/tenants
PUT    /api/v1/admin/tenants/{id}
POST   /api/v1/admin/tenants/{id}/suspend

# Platform Monitoring
GET    /api/v1/admin/system-health
GET    /api/v1/admin/usage-statistics
GET    /api/v1/admin/revenue-summary

# Billing
GET    /api/v1/admin/subscriptions
POST   /api/v1/admin/invoices/{id}/generate
```

#### Bus Owner/Operations Manager APIs
```
# Unified Company & Operations Management
GET    /api/v1/management/dashboard
GET    /api/v1/management/company/profile
PUT    /api/v1/management/company/settings

# Fleet Management
GET    /api/v1/management/buses
POST   /api/v1/management/buses
PUT    /api/v1/management/buses/{id}
DELETE /api/v1/management/buses/{id}
GET    /api/v1/management/buses/{id}/location
GET    /api/v1/management/fleet/utilization

# Route & Schedule Management
GET    /api/v1/management/routes
POST   /api/v1/management/routes
PUT    /api/v1/management/routes/{id}
DELETE /api/v1/management/routes/{id}
GET    /api/v1/management/schedules
POST   /api/v1/management/schedules
PUT    /api/v1/management/schedules/{id}

# Trip Management
GET    /api/v1/management/trips
POST   /api/v1/management/trips
PUT    /api/v1/management/trips/{id}
DELETE /api/v1/management/trips/{id}
POST   /api/v1/management/trips/{id}/assign-staff
GET    /api/v1/management/trips/{id}/manifest

# Staff Management
GET    /api/v1/management/staff
POST   /api/v1/management/staff
PUT    /api/v1/management/staff/{id}
DELETE /api/v1/management/staff/{id}
GET    /api/v1/management/staff/available
POST   /api/v1/management/staff/{id}/assign

# Financial Management
GET    /api/v1/management/revenue/summary
GET    /api/v1/management/expense/summary
GET    /api/v1/management/profitability
GET    /api/v1/management/pending-dues
PUT    /api/v1/management/dues/{id}/settle
GET    /api/v1/management/cash-settlements
POST   /api/v1/management/settlements/{id}/approve

# Booking & Ticketing Oversight
GET    /api/v1/management/bookings
POST   /api/v1/management/bookings
PUT    /api/v1/management/bookings/{id}
DELETE /api/v1/management/bookings/{id}
GET    /api/v1/management/ticket-sales

# Real-time Monitoring
GET    /api/v1/management/gps/fleet-tracking
GET    /api/v1/management/trips/active
GET    /api/v1/management/alerts
POST   /api/v1/management/broadcast-message

# Reports
GET    /api/v1/management/reports/daily-operations
GET    /api/v1/management/reports/staff-performance
GET    /api/v1/management/reports/route-performance
GET    /api/v1/management/reports/financial-summary
```

#### Counter Staff APIs
```
# Booking Management
POST   /api/v1/bookings
GET    /api/v1/bookings/{ref}
PUT    /api/v1/bookings/{id}
POST   /api/v1/bookings/{id}/cancel

# Ticketing
POST   /api/v1/tickets/generate
GET    /api/v1/tickets/{number}
POST   /api/v1/tickets/{id}/print

# Passenger Management
POST   /api/v1/passengers
GET    /api/v1/passengers/search
GET    /api/v1/passengers/{id}/history

# Counter Operations
POST   /api/v1/counter/open-shift
POST   /api/v1/counter/close-shift
GET    /api/v1/counter/balance
POST   /api/v1/counter/reconcile

# Payment Processing
POST   /api/v1/payments/cash
POST   /api/v1/payments/digital
POST   /api/v1/refunds/process
```

#### Driver/Conductor APIs (Mobile)
```
# Unified Authentication
POST   /api/v1/mobile/login
POST   /api/v1/mobile/logout
POST   /api/v1/mobile/change-password

# Trip Operations
GET    /api/v1/mobile/today-trips
POST   /api/v1/mobile/trips/{id}/check-in
POST   /api/v1/mobile/trips/{id}/start
POST   /api/v1/mobile/trips/{id}/complete
GET    /api/v1/mobile/trips/{id}/route
GET    /api/v1/mobile/trips/{id}/manifest

# GPS & Navigation
POST   /api/v1/mobile/location/update
GET    /api/v1/mobile/trips/{id}/navigation
POST   /api/v1/mobile/trips/{id}/stop-reached
GET    /api/v1/mobile/trips/{id}/next-stop

# Ticket Operations
POST   /api/v1/mobile/tickets/scan
GET    /api/v1/mobile/tickets/{id}/verify
POST   /api/v1/mobile/tickets/{id}/validate
GET    /api/v1/mobile/trips/{id}/available-seats
POST   /api/v1/mobile/tickets/sell        # Onboard ticket sales
GET    /api/v1/mobile/trips/{id}/boarded-count

# Cash Collection & Payments
POST   /api/v1/mobile/payments/collect
GET    /api/v1/mobile/cash-balance
POST   /api/v1/mobile/cash-handover
GET    /api/v1/mobile/pending-dues         # View pending payments
GET    /api/v1/mobile/collection-summary
POST   /api/v1/mobile/payments/record

# Expense Management
POST   /api/v1/mobile/expenses/fuel
POST   /api/v1/mobile/expenses/toll
POST   /api/v1/mobile/expenses/other
GET    /api/v1/mobile/expenses/summary

# Incident & Emergency
POST   /api/v1/mobile/incidents/report
POST   /api/v1/mobile/breakdown/report
POST   /api/v1/mobile/sos
GET    /api/v1/mobile/emergency-contacts

# Shift Management
GET    /api/v1/mobile/shift-summary
POST   /api/v1/mobile/shift/start
POST   /api/v1/mobile/shift/end
GET    /api/v1/mobile/performance-summary
```

#### Passenger APIs (Public)
```
# Search & Booking
GET    /api/v1/public/search/trips
GET    /api/v1/public/routes
GET    /api/v1/public/trips/{id}/availability

# Passenger Registration
POST   /api/v1/public/register
POST   /api/v1/public/login
POST   /api/v1/public/verify-otp

# Booking Management
POST   /api/v1/passenger/bookings
GET    /api/v1/passenger/bookings
GET    /api/v1/passenger/bookings/{ref}
POST   /api/v1/passenger/bookings/{id}/cancel

# Tickets
GET    /api/v1/passenger/tickets
GET    /api/v1/passenger/tickets/{id}/download

# Profile
GET    /api/v1/passenger/profile
PUT    /api/v1/passenger/profile
GET    /api/v1/passenger/loyalty-points

# Tracking
GET    /api/v1/passenger/track-bus/{trip_id}
```

### 4.4 GPS & Real-time APIs

#### WebSocket Endpoints
```
ws://api/v1/tracking/live              # Live GPS updates
ws://api/v1/trips/{id}/tracking       # Trip-specific tracking
ws://api/v1/driver/navigation         # Driver navigation updates
ws://api/v1/notifications             # Real-time notifications
```

#### GPS REST APIs
```
GET    /api/v1/gps/vehicles            # All vehicle locations
GET    /api/v1/gps/vehicles/{id}      # Single vehicle location
POST   /api/v1/gps/track              # Update GPS position
GET    /api/v1/gps/history            # Historical tracking
GET    /api/v1/gps/trips/{id}/replay  # Trip replay

# Geofencing
POST   /api/v1/geofences              # Create geofence
GET    /api/v1/geofences/{id}/status  # Vehicles in geofence
POST   /api/v1/geofences/{id}/alert   # Set geofence alerts
```

### 4.5 Reporting APIs (Role-Based Access)

```
# Operational Reports
GET    /api/v1/reports/daily-operations      # Operations Manager
GET    /api/v1/reports/trip-summary          # Operations Manager
GET    /api/v1/reports/driver-performance    # Operations Manager
GET    /api/v1/reports/conductor-performance # Operations Manager

# Financial Reports  
GET    /api/v1/reports/revenue-summary       # Bus Owner
GET    /api/v1/reports/booking-trends        # Bus Owner
GET    /api/v1/reports/counter-collections   # Operations Manager
GET    /api/v1/reports/expense-analysis      # Bus Owner

# Counter Reports
GET    /api/v1/reports/shift-summary         # Counter Staff
GET    /api/v1/reports/daily-sales           # Counter Staff
GET    /api/v1/reports/cash-reconciliation   # Counter Staff

# Platform Reports
GET    /api/v1/reports/tenant-usage          # SaaS Owner
GET    /api/v1/reports/platform-revenue      # SaaS Owner
GET    /api/v1/reports/system-metrics        # SaaS Owner
```

### 4.6 API Response Formats

#### Success Response
```json
{
  "success": true,
  "data": {
    // Response data
  },
  "meta": {
    "timestamp": "2024-01-15T10:30:00Z",
    "version": "v1",
    "request_id": "req_abc123"
  }
}
```

#### Error Response
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "You don't have permission to access this resource",
    "details": "Role required: operations_manager"
  },
  "meta": {
    "timestamp": "2024-01-15T10:30:00Z",
    "request_id": "req_abc123"
  }
}
```

### 4.7 Role-Based Permissions Matrix (CRUD Operations)

| Feature | SaaS Owner | Bus Owner/Ops Manager | Counter Staff | Driver/Conductor | Passenger |
|---------|------------|----------------------|---------------|------------------|-----------|
| **Platform Settings** | CRUD | - | - | - | - |
| **Tenant Management** | CRUD | - | - | - | - |
| **Company Settings** | R | CRUD | - | - | - |
| **Fleet Management** | R | CRUD | R | R | - |
| **Route Management** | R | CRUD | R | R | - |
| **Schedule Management** | R | CRUD | R | R | R |
| **Trip Management** | R | CRUD | R | RU | - |
| **Staff Management** | R | CRUD | - | R (own) | - |
| **Driver/Conductor Management** | R | CRUD | R | R (own) | - |
| **Bus Assignment** | R | CRUD | R | R | - |
| **Booking Management** | R | CRUD | CRUD | CRU | CRU (own) |
| **Ticket Generation** | R | CRUD | CRUD | CRU | R (own) |
| **Ticket Validation** | R | RU | RU | CRU | - |
| **Passenger Management** | R | CRU | CRUD | R | CRUD (own) |
| **Payment Processing** | R | CRU | CRUD | CRU | C |
| **Cash Collection** | R | RU | CRUD | CRU | - |
| **Due Payments View** | R | CRUD | RU | R | R (own) |
| **Refund Processing** | R | CRU | CRU | R | R (own) |
| **GPS Tracking** | CRUD | RU | R | CRU | R (limited) |
| **Financial Reports** | CRUD | CRUD | R | R (own) | - |
| **Operational Reports** | CRUD | CRUD | R | R (own) | - |
| **Counter Operations** | R | CRUD | CRUD | R | - |
| **Counter Shifts** | R | CRU | CRU | R | - |
| **Onboard Sales** | R | RU | R | CRU | - |
| **Trip Expense Management** | R | CRUD | R | CRU | - |
| **Fuel/Toll Recording** | R | RU | - | CRU | - |
| **Maintenance Records** | R | CRUD | R | R | - |
| **Fare Rules** | R | CRUD | R | R | R |
| **Discount Management** | R | CRUD | RU | R | - |
| **Agent Management** | R | CRUD | R | - | - |
| **Emergency/SOS** | R | RU | R | CRU | C |
| **Incident Reports** | R | CRUD | R | CRU | C |
| **Notifications** | CRUD | CRU | R | R | R |
| **Audit Logs** | CRUD | R | - | - | - |
| **Shift/Trip Summary** | R | CRUD | RU | CRU | - |
| **Cash Handover** | R | RU | RU | CRU | - |

**Legend:**
- **C** = Create
- **R** = Read/View
- **U** = Update/Edit
- **D** = Delete
- **CRUD** = Full access (Create, Read, Update, Delete)
- **-** = No access
- **(own)** = Only their own data/records

**Legend:**
- **C** = Create
- **R** = Read/View
- **U** = Update/Edit
- **D** = Delete
- **CRUD** = Full access (Create, Read, Update, Delete)
- **-** = No access
- **(own)** = Only their own data/records

---

## 5. Mobile App Features by Role
 
### 5.1 Driver/Conductor Mobile App (Unified)

**Core Features**:
- Dashboard with today's assigned trips
- Digital trip sheet and passenger manifest
- Turn-by-turn navigation with route guidance
- Real-time GPS tracking
- QR code scanner for ticket validation
- Onboard ticket sales capability
- Cash collection management
- View pending dues and payment status
- Seat availability checker
- Boarding/deboarding passenger count
- Fuel and expense logging
- Speed monitoring and alerts
- Emergency SOS button
- Two-way communication with operations
- Stop announcement system
- Shift summary and cash reconciliation 
 - Break time management
- Incident reporting

### 5.2 Passenger Mobile App

**Core Features**:
- Trip search and booking
- Seat selection with visual layout
- Multiple payment options
- Digital ticket with QR code
- Live bus tracking
- Push notifications for trip updates
- Booking history
- Profile management
- Loyalty points tracking
- Ratings and feedback

---

## 6. Security & Access Control

### 6.1 Role-Based Access Control (RBAC)

```sql
-- Role Permissions Table
role_permissions
├── id (UUID, PK)
├── role (ENUM: saas_owner/bus_owner/counter_staff/driver_conductor)
├── resource (VARCHAR) - e.g., 'bookings', 'trips', 'cash'
├── action (VARCHAR) - e.g., 'create', 'read', 'update', 'delete'
├── conditions (JSONB) - additional constraints
└── created_at (TIMESTAMP)
```

### 6.2 API Security by Role

- **SaaS Owner**: Full platform access with master API key
- **Bus Owner/Ops Manager**: Full tenant-scoped access to all company resources
- **Counter Staff**: Booking, ticketing, and counter cash operations
- **Driver/Conductor**: Trip operations, GPS updates, ticket validation, cash collection
- **Passenger**: Own bookings and public information only

### 6.3 Data Access Restrictions

- Tenant isolation at schema level
- Row-level security for user-specific data
- Column-level encryption for sensitive data (cash amounts, payment details)
- API rate limiting per role
- Session management with role-specific timeouts
- Cash handling audit trails for driver/conductor roles

---

## 7. Implementation Considerations

### 7.1 Performance Optimization

**By Role**:
- **High-frequency operations** (GPS updates from Driver/Conductor): Use batch processing
- **Counter Staff queries**: Index on booking reference and passenger phone
- **Driver/Conductor operations**: Cache trip manifest and cash balance locally
- **Bus Owner/Ops Manager dashboard**: Use materialized views for analytics

### 7.2 Offline Capabilities

**Driver/Conductor App**:
- Cache route data for offline navigation
- Queue GPS updates when offline
- Download manifest for offline validation
- Local ticket validation with sync later
- Offline cash collection recording
- Store pending dues information locally
- Sync all data when connection restored

### 7.3 Cash Management Features

**Driver/Conductor Specific**:
- Real-time cash balance tracking
- Digital cash register in mobile app
- Automatic calculation of cash to handover
- Expense deduction from collected cash
- Daily settlement reminders
- Discrepancy alerts for Bus Owner/Ops Manager
- Cash audit trail with timestamps

### 7.4 Scalability Considerations

- Separate read/write databases for different roles
- Dedicated GPS data pipeline for staff location updates
- CDN for passenger-facing static content
- Rate limiting based on role and operation type
- Optimized cash settlement calculations during off-peak hours

This comprehensive design provides a complete multi-user platform with clear role separation, appropriate access controls, and optimized features for each user type in the bus fleet management and ticketing system.