# BusOps Database Schema Design

## 🎯 Overview

Our database has 4 main tables that work together to handle bus bookings:

```
routes (The bus routes: Dhaka → Chittagong)
  ↓
trips (Scheduled departures: Tomorrow at 8 AM on Route 1)
  ↓
seats (40 seats in this trip, each tracked individually)
  ↓
bookings (Passenger reserves Seat 12 in Trip 5)
```

---

## Table 1: ROUTES

**What it stores:** Bus routes (origin, destination, stops, price)

**Example data:**
- Route 1: Dhaka → Chittagong (350 km, 6 hours, 1200 BDT)
- Route 2: Dhaka → Sylhet (250 km, 5 hours, 900 BDT)

**Columns:**

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| id | SERIAL PRIMARY KEY | Unique ID (auto-increments) | 1, 2, 3... |
| origin | VARCHAR(100) | Starting city | "Dhaka" |
| destination | VARCHAR(100) | Ending city | "Chittagong" |
| distance_km | INTEGER | Distance in kilometers | 350 |
| duration_hours | DECIMAL(3,1) | Estimated travel time | 6.5 |
| base_price | DECIMAL(10,2) | Ticket price in BDT | 1200.00 |
| stops | JSONB | Intermediate stops (array) | ["Comilla", "Feni"] |
| is_active | BOOLEAN | Is route currently active? | true |
| created_at | TIMESTAMP | When route was created | 2025-10-14 16:00:00 |
| updated_at | TIMESTAMP | Last update time | 2025-10-14 16:00:00 |

---

## Table 2: TRIPS

**What it stores:** Scheduled departures on a specific route

**Example data:**
- Trip 1: Route 1 (Dhaka → Chittagong), Tomorrow 8 AM, Bus ABC-123
- Trip 2: Route 1 (Dhaka → Chittagong), Tomorrow 2 PM, Bus XYZ-789

**Columns:**

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| id | SERIAL PRIMARY KEY | Unique trip ID | 1, 2, 3... |
| route_id | INTEGER (FK → routes.id) | Which route is this trip on? | 1 |
| departure_time | TIMESTAMP | When does bus depart? | 2025-10-15 08:00:00 |
| arrival_time | TIMESTAMP | Expected arrival | 2025-10-15 14:00:00 |
| bus_number | VARCHAR(50) | Bus registration number | "ABC-123" |
| bus_type | VARCHAR(50) | Type of bus | "AC Sleeper" |
| total_seats | INTEGER | Total seats in this bus | 40 |
| available_seats | INTEGER | How many seats left? | 35 |
| status | VARCHAR(20) | Trip status | "scheduled" |
| created_at | TIMESTAMP | When trip was created | 2025-10-14 16:00:00 |
| updated_at | TIMESTAMP | Last update | 2025-10-14 16:00:00 |

**Status values:**
- "scheduled" = Not started yet
- "in_progress" = Bus is traveling
- "completed" = Arrived at destination
- "cancelled" = Trip cancelled

---

## Table 3: SEATS

**What it stores:** Individual seat tracking for each trip

**Example data:**
- Seat A1 in Trip 1: Available
- Seat A2 in Trip 1: Booked
- Seat A3 in Trip 1: Available

**Columns:**

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| id | SERIAL PRIMARY KEY | Unique seat ID | 1, 2, 3... |
| trip_id | INTEGER (FK → trips.id) | Which trip is this seat in? | 1 |
| seat_number | VARCHAR(10) | Seat number/label | "A1", "B12" |
| seat_type | VARCHAR(20) | Type of seat | "window", "aisle" |
| is_available | BOOLEAN | Is seat available to book? | true / false |
| is_blocked | BOOLEAN | Temporarily held during checkout | false |
| blocked_until | TIMESTAMP | When does hold expire? | NULL |
| created_at | TIMESTAMP | When seat was created | 2025-10-14 16:00:00 |
| updated_at | TIMESTAMP | Last update | 2025-10-14 16:00:00 |

**Why track each seat?** Prevents double-booking! Two people can't book seat A1.

---

## Table 4: BOOKINGS

**What it stores:** Passenger reservations

**Example data:**
- Booking #1: John Doe booked Seat A1 in Trip 1 for 1200 BDT

**Columns:**

| Column | Type | Description | Example |
|--------|------|-------------|---------|
| id | SERIAL PRIMARY KEY | Unique booking ID | 1, 2, 3... |
| booking_reference | VARCHAR(20) UNIQUE | Customer-facing booking code | "BUS-ABC123" |
| trip_id | INTEGER (FK → trips.id) | Which trip? | 1 |
| seat_id | INTEGER (FK → seats.id) | Which seat? | 5 |
| passenger_name | VARCHAR(100) | Passenger full name | "John Doe" |
| passenger_phone | VARCHAR(20) | Contact number | "+8801712345678" |
| passenger_email | VARCHAR(100) | Email address | "john@example.com" |
| num_passengers | INTEGER | Number of passengers (if group) | 1 |
| total_price | DECIMAL(10,2) | Total amount paid | 1200.00 |
| payment_status | VARCHAR(20) | Payment status | "paid" |
| payment_method | VARCHAR(50) | How they paid | "bkash" |
| booking_status | VARCHAR(20) | Booking status | "confirmed" |
| booked_at | TIMESTAMP | When booking was made | 2025-10-14 16:00:00 |
| created_at | TIMESTAMP | Record creation time | 2025-10-14 16:00:00 |
| updated_at | TIMESTAMP | Last update | 2025-10-14 16:00:00 |

**Payment Status:**
- "pending" = Awaiting payment
- "paid" = Payment successful
- "failed" = Payment failed
- "refunded" = Money returned

**Booking Status:**
- "pending" = Not confirmed yet
- "confirmed" = Seat reserved and paid
- "cancelled" = Booking cancelled
- "completed" = Trip finished

---

## 🔗 How Tables Connect (Relationships)

```
ROUTES (1) ──< has many >── TRIPS (many)
  ↓
  One route (Dhaka → Chittagong) has many trips (8 AM, 2 PM, 8 PM)

TRIPS (1) ──< has many >── SEATS (many)
  ↓
  One trip has many seats (40 seats per bus)

TRIPS (1) ──< has many >── BOOKINGS (many)
  ↓
  One trip can have many bookings (multiple passengers)

SEATS (1) ──< has one >── BOOKING (1 or 0)
  ↓
  One seat can have zero or one booking (not double-booked)
```

---

## 🎯 Design Principles We're Following

1. **Primary Keys:** Every table has an `id` (auto-incrementing)
2. **Foreign Keys:** Connect tables (trip_id links to trips.id)
3. **Timestamps:** Track when records are created/updated
4. **Status Fields:** Track state (scheduled, confirmed, paid, etc.)
5. **Validation:** Data types ensure clean data (INTEGER for numbers, VARCHAR for text)
6. **Indexes:** (We'll add these later for speed)

---

## 📝 Next Steps

1. ✅ Understand this design
2. ⏭️ Write SQL to create these tables
3. ⏭️ Add sample data (seed)
4. ⏭️ Build APIs to interact with these tables

---

**This is your blueprint!** Everything we build for the next 2 weeks uses these 4 tables.
