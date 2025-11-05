# Live Demo Functionality Guide for Pothik (পথিক)
## Comprehensive Demo Experience for Bus Company Owners

**Purpose:** Allow potential bus company owners to explore the entire platform from multiple perspectives without registration or commitment.

---

## 🎯 Demo Strategy: Multi-Perspective Interactive Tour

### Core Philosophy
Bus company owners need to see:
1. **What passengers see** (customer experience)
2. **What agents see** (agent portal & commission system)
3. **What they'll see** (admin dashboard & analytics)
4. **How money flows** (revenue, commissions, payments)

---

## 📱 Demo Landing Page Structure

### Demo Home Page (demo.html)

```
┌─────────────────────────────────────────────────────┐
│  🚌 Welcome to Pothik Live Demo                     │
│  Experience the Complete Bus Management Platform    │
├─────────────────────────────────────────────────────┤
│                                                      │
│  👤 Choose Your Perspective:                        │
│                                                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────┐ │
│  │   👔 Admin    │  │  🤝 Agent    │  │ 👥 Pass  │ │
│  │   Dashboard   │  │   Portal     │  │ -enger   │ │
│  │              │  │              │  │ View     │ │
│  │ [Enter Demo] │  │ [Enter Demo] │  │ [Enter]  │ │
│  └──────────────┘  └──────────────┘  └──────────┘ │
│                                                      │
│  Or take a:                                         │
│  🎬 [Guided Video Tour] 📊 [View Sample Reports]   │
└─────────────────────────────────────────────────────┘
```

### Key Features:
- **No Login Required** - Instant access to all demo sections
- **Pre-populated Data** - Realistic demo data from "Green Line Demo Paribahan"
- **Interactive Elements** - Users can click, filter, and explore
- **Reset Button** - "Start Fresh" to reset demo data
- **Contextual Tooltips** - Explain features as users explore

---

## 1️⃣ Admin Dashboard Demo

### What Bus Owners Need to See:

#### A. Dashboard Overview
```
┌─────────────────────────────────────────────────────┐
│ 📊 Green Line Demo - Dashboard                      │
├──────────────┬──────────────┬──────────────────────┤
│ Today's      │ This Month   │ Active               │
│ Revenue      │ Bookings     │ Trips                │
│ ৳45,600      │ 1,247        │ 24                   │
│ +12% ↑       │ +8% ↑        │ Running now          │
├──────────────┴──────────────┴──────────────────────┤
│                                                      │
│ 📈 Revenue Trends (Last 7 Days)                     │
│ [Interactive Line Chart]                            │
│                                                      │
│ 🚌 Live Trip Status                                 │
│ ┌─────────────────────────────────────────────┐   │
│ │ Dhaka → Chittagong | Bus: DM-GA-1234       │   │
│ │ Departure: 8:00 AM | Seats: 28/40 booked   │   │
│ │ [View Details] [Manage Seats]              │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ 💰 Recent Bookings (Real-time)                     │
│ [Live updating table with bookings]                │
│                                                      │
│ 🤝 Agent Performance                                │
│ [Top agents by bookings & commission earned]       │
└─────────────────────────────────────────────────────┘
```

**Interactive Features:**
- ✅ Click on revenue chart to see detailed breakdown
- ✅ Filter bookings by date range, route, status
- ✅ View individual booking details
- ✅ See real-time seat availability
- ✅ Export reports to PDF/Excel

#### B. Routes & Trips Management
```
┌─────────────────────────────────────────────────────┐
│ 🛣️ Routes & Trips Management                        │
├─────────────────────────────────────────────────────┤
│ [+ Add New Route] [+ Create Trip]                  │
│                                                      │
│ Active Routes:                                      │
│ ┌─────────────────────────────────────────────┐   │
│ │ Dhaka → Chittagong                          │   │
│ │ Distance: 244km | Duration: 4.5hrs          │   │
│ │ Base Price: ৳700 | Active Trips: 8          │   │
│ │ [Edit] [View Analytics] [Create Trip]      │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ Upcoming Trips (Next 24 Hours):                    │
│ [Sortable table with trip details]                 │
│                                                      │
│ Trip Performance:                                   │
│ • Most Profitable Route: Dhaka → Chittagong       │
│ • Best Day: Friday (avg 92% occupancy)            │
│ • Peak Hours: 8:00 AM, 10:00 PM                   │
└─────────────────────────────────────────────────────┘
```

**Demo Interactions:**
- ✅ Click "Add New Route" → See form with validation
- ✅ Click "Create Trip" → Auto-generate seats based on bus layout
- ✅ View seat map (2x2, 2x3 layouts)
- ✅ Set dynamic pricing rules
- ✅ View route profitability analysis

#### C. Agent Management
```
┌─────────────────────────────────────────────────────┐
│ 🤝 Agent Network Management                         │
├─────────────────────────────────────────────────────┤
│ Total Agents: 45 | Active: 42 | Pending: 3        │
│                                                      │
│ Pending Approvals:                                  │
│ ┌─────────────────────────────────────────────┐   │
│ │ Kamal Hossain | +8801712345678             │   │
│ │ Applied: 2 hours ago                        │   │
│ │ [Approve] [Reject] [View Details]          │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ Top Performing Agents (This Month):                │
│ ┌─────────────────────────────────────────────┐   │
│ │ #1 Rahman Ali | AGT-A38D7A                  │   │
│ │    Bookings: 124 | Revenue: ৳86,800         │   │
│ │    Commission Earned: ৳3,906 (4.5%)         │   │
│ │    [View Profile] [Adjust Commission]      │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ Commission Settings:                                │
│ • Default Rate: 3.0%                               │
│ • Top Performers: 4.5%                             │
│ • New Agents: 2.5%                                 │
│ [Edit Commission Tiers]                            │
└─────────────────────────────────────────────────────┘
```

**Demo Interactions:**
- ✅ Approve/reject agent applications
- ✅ View agent booking history
- ✅ Adjust commission rates
- ✅ See commission payout reports
- ✅ Export agent performance data

#### D. Revenue & Analytics
```
┌─────────────────────────────────────────────────────┐
│ 💰 Revenue Analytics & Reports                      │
├─────────────────────────────────────────────────────┤
│ Date Range: [Last 30 Days ▼]                       │
│                                                      │
│ 📊 Revenue Breakdown:                               │
│ ┌─────────────────────────────────────────────┐   │
│ │ Total Revenue:        ৳12,45,600            │   │
│ │ Agent Commissions:    ৳43,596 (3.5%)       │   │
│ │ Platform Fees:        ৳0                    │   │
│ │ Net Revenue:          ৳12,02,004            │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ 📈 Revenue by Route:                                │
│ [Interactive Pie Chart]                             │
│ • Dhaka → Chittagong: 42%                          │
│ • Dhaka → Sylhet: 28%                              │
│ • Dhaka → Cox's Bazar: 18%                         │
│ • Others: 12%                                       │
│                                                      │
│ 📅 Booking Trends:                                  │
│ [Line Chart showing daily bookings]                │
│                                                      │
│ 💳 Payment Methods:                                 │
│ • Cash: 45% | bKash: 30% | Card: 15% | Nagad: 10% │
│                                                      │
│ [Export Report] [Schedule Email] [Print]           │
└─────────────────────────────────────────────────────┘
```

**Demo Interactions:**
- ✅ Change date ranges dynamically
- ✅ Drill down into specific routes
- ✅ View payment gateway integration
- ✅ See refund/cancellation reports
- ✅ Compare month-over-month growth

#### E. Settings & Customization
```
┌─────────────────────────────────────────────────────┐
│ ⚙️ Business Settings                                 │
├─────────────────────────────────────────────────────┤
│ Company Profile:                                    │
│ • Name: Green Line Demo Paribahan                  │
│ • Subdomain: greenlinedemo.pothik.com              │
│ • Contact: +8801812345678                          │
│                                                      │
│ Branding:                                           │
│ • Primary Color: [#006A4E] 🎨                      │
│ • Logo: [Upload]                                    │
│ • Custom Domain: ✓ Available in Pro plan           │
│                                                      │
│ Booking Settings:                                   │
│ • Advance Booking: 30 days                         │
│ • Cancellation: Up to 2 hours before               │
│ • Refund: 90% before 24hrs, 50% before 2hrs       │
│                                                      │
│ Notifications:                                      │
│ • SMS: ✓ Enabled (via Twilio)                      │
│ • Email: ✓ Enabled                                  │
│ • Push: ✓ Enabled (PWA)                            │
│                                                      │
│ Integrations:                                       │
│ • SSL Commerz: ✓ Connected                         │
│ • bKash Merchant: ✓ Connected                      │
│ • Nagad: [Connect]                                  │
└─────────────────────────────────────────────────────┘
```

---

## 2️⃣ Agent Portal Demo

### What Agents See:

#### A. Agent Dashboard
```
┌─────────────────────────────────────────────────────┐
│ 🤝 Agent Portal - Rahman Ali (AGT-A38D7A)          │
├──────────────┬──────────────┬──────────────────────┤
│ Today's      │ This Month   │ Commission           │
│ Bookings     │ Bookings     │ Earned               │
│ 8            │ 124          │ ৳3,906               │
│ ৳5,600       │ ৳86,800      │ Rate: 4.5%           │
├──────────────┴──────────────┴──────────────────────┤
│                                                      │
│ 🎫 Quick Booking                                     │
│ ┌─────────────────────────────────────────────┐   │
│ │ From: [Dhaka ▼]  To: [Chittagong ▼]       │   │
│ │ Date: [Tomorrow ▼]  [Search Trips]         │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ Available Trips:                                    │
│ ┌─────────────────────────────────────────────┐   │
│ │ 🚌 DM-GA-1234 | 8:00 AM                    │   │
│ │ Seats Available: 12/40                      │   │
│ │ Price: ৳700 | Your Commission: ৳31.50      │   │
│ │ [Book Now] [View Seat Map]                 │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ 📊 My Performance:                                  │
│ • Rank: #1 of 45 agents                            │
│ • Success Rate: 98.2%                              │
│ • Avg. Booking Value: ৳700                         │
└─────────────────────────────────────────────────────┘
```

**Demo Interactions:**
- ✅ Search for trips
- ✅ View interactive seat map (click to select seats)
- ✅ Book single or multiple seats
- ✅ Add passenger details per seat
- ✅ See real-time commission calculation
- ✅ Print ticket/send SMS

#### B. Agent Booking Process (Step-by-Step)
```
Step 1: Search & Select Trip
┌─────────────────────────────────────────────────────┐
│ 🔍 Search Results                                    │
│                                                      │
│ ✓ [Selected] DM-GA-1234 | 8:00 AM                 │
│   Dhaka → Chittagong | ৳700                         │
│   [Next: Choose Seats]                              │
└─────────────────────────────────────────────────────┘

Step 2: Interactive Seat Selection
┌─────────────────────────────────────────────────────┐
│ 💺 Select Seats (2x2 Layout)                        │
│                                                      │
│ Front                    [Driver]                   │
│  A1  B1  |  C1  D1  ✓ Available                    │
│  A2  B2  |  C2  D2  ⊗ Booked                       │
│  A3  B3  |  🔲  🔲  ◻ Selected (Your Choice)      │
│  A4  B4  |  C4  D4                                  │
│  ...                                                │
│ Back                                                │
│                                                      │
│ Selected: C3, D3 (2 seats)                         │
│ Price: ৳1,400 | Commission: ৳63                     │
│ [Next: Passenger Details]                           │
└─────────────────────────────────────────────────────┘

Step 3: Passenger Information
┌─────────────────────────────────────────────────────┐
│ 👤 Passenger Details                                 │
│                                                      │
│ Seat C3 (Window):                                   │
│ Name: [Abdul Rahman         ]                       │
│ Phone: [+8801712345678      ]                       │
│ Age: [35] Gender: [Male ▼]                         │
│                                                      │
│ Seat D3 (Aisle):                                    │
│ Name: [Fatema Begum         ]                       │
│ Phone: [+8801812345678      ]                       │
│ Age: [32] Gender: [Female ▼]                       │
│                                                      │
│ [Next: Payment]                                     │
└─────────────────────────────────────────────────────┘

Step 4: Payment & Confirmation
┌─────────────────────────────────────────────────────┐
│ 💳 Payment                                           │
│                                                      │
│ Booking Summary:                                    │
│ • Trip: Dhaka → Chittagong (8:00 AM)               │
│ • Seats: C3, D3 (2 seats)                          │
│ • Total: ৳1,400                                     │
│ • Your Commission: ৳63.00                           │
│                                                      │
│ Payment Method:                                     │
│ ◉ Cash (Collect from customer)                     │
│ ○ bKash                                             │
│ ○ Card                                              │
│                                                      │
│ [Confirm Booking]                                   │
└─────────────────────────────────────────────────────┘

Step 5: Success!
┌─────────────────────────────────────────────────────┐
│ ✅ Booking Confirmed!                                │
│                                                      │
│ Booking Reference: BK-2025-00145                   │
│                                                      │
│ [Print Ticket] [Send SMS] [Email Receipt]          │
│ [Book Another] [View My Bookings]                  │
└─────────────────────────────────────────────────────┘
```

#### C. Agent Earnings & Reports
```
┌─────────────────────────────────────────────────────┐
│ 💰 My Earnings & Commission                         │
├─────────────────────────────────────────────────────┤
│ Commission Rate: 4.5% (Top Performer Tier)         │
│                                                      │
│ This Month:                                         │
│ • Total Bookings: 124                               │
│ • Total Revenue Generated: ৳86,800                  │
│ • Commission Earned: ৳3,906                         │
│ • Pending Payout: ৳3,906                           │
│ • Next Payout: 1st of next month                   │
│                                                      │
│ 📊 Earnings Trend (Last 6 Months):                  │
│ [Bar Chart showing monthly commission]             │
│                                                      │
│ Top Routes:                                         │
│ 1. Dhaka → Chittagong: ৳1,580 (52 bookings)       │
│ 2. Dhaka → Sylhet: ৳980 (32 bookings)             │
│ 3. Dhaka → Cox's Bazar: ৳650 (18 bookings)        │
│                                                      │
│ [Request Payout] [Download Report]                 │
└─────────────────────────────────────────────────────┘
```

---

## 3️⃣ Passenger View Demo

### What Passengers See:

#### A. Passenger Booking Flow
```
┌─────────────────────────────────────────────────────┐
│ 🚌 Green Line Paribahan - Book Your Journey         │
├─────────────────────────────────────────────────────┤
│ 🔍 Search Trips                                      │
│                                                      │
│ From: [Dhaka           ▼]                           │
│ To:   [Chittagong      ▼]                           │
│ Date: [Tomorrow        📅]                          │
│ Passengers: [2         ▼]                           │
│                                                      │
│ [Search Available Trips]                            │
│                                                      │
│ Available Trips:                                    │
│ ┌─────────────────────────────────────────────┐   │
│ │ 🕗 8:00 AM - AC Deluxe                      │   │
│ │ ⏱ 4.5 hours | ⭐ 4.8/5 (245 reviews)       │   │
│ │ 💺 12 seats left | ৳700 per seat           │   │
│ │ [View Details] [Book Now]                  │   │
│ └─────────────────────────────────────────────┘   │
│                                                      │
│ ┌─────────────────────────────────────────────┐   │
│ │ 🕘 10:00 AM - Non-AC                        │   │
│ │ ⏱ 5 hours | ⭐ 4.5/5 (180 reviews)         │   │
│ │ 💺 20 seats left | ৳500 per seat           │   │
│ │ [View Details] [Book Now]                  │   │
│ └─────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
```

**Passenger Features:**
- ✅ Easy search with autocomplete
- ✅ Filter by time, price, bus type
- ✅ View bus amenities (AC, WiFi, Charging)
- ✅ Read reviews and ratings
- ✅ Track booking history
- ✅ Receive SMS/Email confirmations

---

## 4️⃣ Key Demo Features to Showcase

### A. Real-Time Updates
```javascript
// Simulated real-time booking notifications
"🔔 New booking just now!"
"Rahman Ali (Agent) booked 2 seats - DM-GA-1234"
"Revenue: ৳1,400 | Commission: ৳63"

// Live seat availability updates
"💺 Seat B3 just booked by Agent Kamal"
"12 → 11 seats remaining"
```

### B. Mobile Responsiveness
- Show how it looks on phone (passenger mobile booking)
- Agent can book on-the-go
- Admin can check dashboard from anywhere

### C. Bilingual Support (English/Bengali)
- Toggle language to show Bengali interface
- All reports available in both languages

### D. Analytics & Insights
```
💡 Smart Insights (AI-Powered):

• "Friday 8:00 AM trips sell out fastest. Consider adding more buses."
• "Dhaka → Chittagong route is 23% more profitable than others."
• "Agent Rahman Ali has 98% success rate - consider increasing commission."
• "60% of bookings happen between 6 PM - 10 PM. Peak hours!"
```

---

## 5️⃣ Demo Implementation Plan

### Technical Setup:

#### A. Demo Database (Pre-populated)
```sql
-- Demo Operator
INSERT INTO operators (company_name, subdomain) VALUES
('Green Line Demo Paribahan', 'greenlinedemo');

-- Demo Routes (5 popular routes)
INSERT INTO routes (operator_id, origin, destination, distance_km, base_price) VALUES
(1, 'Dhaka', 'Chittagong', 244, 700),
(1, 'Dhaka', 'Sylhet', 242, 600),
(1, 'Dhaka', "Cox's Bazar", 400, 1200),
(1, 'Dhaka', 'Barishal', 200, 500),
(1, 'Dhaka', 'Rajshahi', 256, 650);

-- Demo Trips (next 7 days, 3-4 trips per day)
-- With realistic seat occupancy (50-80%)

-- Demo Agents (10 agents with varying performance)

-- Demo Bookings (last 30 days, ~1200 bookings)
-- With different payment methods, statuses

-- Demo Payments (matching bookings)
```

#### B. Demo Mode Indicators
```html
<!-- Banner at top of demo -->
<div class="demo-banner">
  🎬 DEMO MODE - Exploring as Green Line Demo Paribahan
  <button>Exit Demo</button> | <button>Reset Data</button>
</div>
```

#### C. Session Management
```javascript
// Store demo session
sessionStorage.setItem('demoMode', 'true');
sessionStorage.setItem('demoRole', 'admin'); // or 'agent' or 'passenger'
sessionStorage.setItem('demoUserId', 'demo-admin-1');

// Auto-reset after 30 minutes of inactivity
```

### Interactive Tooltips:
```html
<!-- First-time visitor guidance -->
<div class="tooltip pulse">
  👋 Click here to see today's revenue breakdown
</div>

<div class="tooltip">
  💡 This chart shows booking trends over the last 7 days
</div>
```

---

## 6️⃣ Demo Video/Guided Tour Option

### 3-Minute Video Tour Script:

**[0:00-0:30] Introduction**
- "Welcome to Pothik - Bangladesh's leading bus management platform"
- "See how we help bus operators increase revenue by 300%"

**[0:30-1:00] Admin Dashboard**
- Show live dashboard with real-time bookings
- Highlight revenue analytics and insights

**[1:00-1:30] Agent Portal**
- Show how agents book tickets in seconds
- Demonstrate seat selection and commission tracking

**[1:30-2:00] Passenger Experience**
- Show smooth booking flow from customer perspective
- Highlight SMS confirmations and mobile app

**[2:00-2:30] Reports & Analytics**
- Show detailed revenue reports
- Demonstrate export functionality

**[2:30-3:00] Call to Action**
- "Start your 14-day free trial today"
- "No credit card required"

---

## 7️⃣ Sample Reports to Display

### A. Daily Operations Report
```
📊 Daily Operations Report - January 15, 2025
Green Line Demo Paribahan

Summary:
• Total Trips: 24
• Total Bookings: 87
• Revenue: ৳45,600
• Occupancy Rate: 72%
• Agent Bookings: 56 (64%)
• Direct Bookings: 31 (36%)

Top Route: Dhaka → Chittagong (28 bookings)
Top Agent: Rahman Ali (12 bookings, ৳540 commission)
Peak Hour: 8:00 AM (18 bookings)

[Download PDF] [Email Report] [Schedule Daily]
```

### B. Monthly Revenue Report
```
📈 Monthly Revenue Report - December 2024
Green Line Demo Paribahan

Revenue: ৳12,45,600 (+15% vs. Nov)
Bookings: 1,247 (+8% vs. Nov)
Avg. Ticket: ৳998
Occupancy: 78%

Revenue by Route:
1. Dhaka → Chittagong: ৳5,23,152 (42%)
2. Dhaka → Sylhet: ৳3,48,768 (28%)
3. Dhaka → Cox's Bazar: ৳2,24,208 (18%)
4. Others: ৳1,49,472 (12%)

Commission Paid: ৳43,596 (35 agents)
Net Revenue: ৳12,02,004

[Export Excel] [Compare Months] [Share with Team]
```

---

## 8️⃣ Demo Success Metrics to Track

Once the demo is live, track:

1. **Engagement Metrics:**
   - % of visitors who click "See Live Demo"
   - Average time spent in demo (target: 5+ minutes)
   - Pages viewed per demo session
   - Most viewed sections (admin vs agent vs passenger)

2. **Conversion Metrics:**
   - Demo → Sign-up rate (target: 15-20%)
   - Demo → Contact sales rate (target: 5-10%)
   - Returning demo visitors (indicates strong interest)

3. **Feature Interest:**
   - Most clicked features in demo
   - Most viewed reports
   - Most used filters/interactions

---

## 9️⃣ Demo Page Technical Specifications

### URL Structure:
```
https://pothik.com/demo
https://pothik.com/demo/admin
https://pothik.com/demo/agent
https://pothik.com/demo/passenger
```

### Technology Stack:
- **Frontend:** HTML5, CSS3, JavaScript (Vanilla or React)
- **Demo Data:** Pre-loaded JSON or localStorage
- **Charts:** Chart.js or Recharts
- **Animations:** Framer Motion or CSS animations
- **Responsive:** Mobile-first design

### Performance:
- Load time: < 2 seconds
- Works offline (PWA)
- Optimized for 3G networks
- < 500KB initial load

---

## 🎯 Final Recommendation: Interactive Demo Flow

```
Landing Page "See Live Demo" Button
           ↓
   Demo Welcome Screen
   "Choose Your View"
           ↓
    ┌──────┼──────┐
    ↓      ↓      ↓
  Admin  Agent  Pass
  Demo   Demo   Demo
    ↓      ↓      ↓
   Each has:
   • Pre-populated realistic data
   • Interactive elements (click, filter, search)
   • Contextual tooltips
   • Sample bookings users can create
   • Reports they can generate
   • Reset button to start over
    ↓
   After exploring:
   • "Ready to start?" CTA
   • Option to schedule call with sales
   • Download full feature list PDF
```

---

## 💡 Pro Tips for Demo Success:

1. **Use Realistic Data** - Real bus operator names (Green Line, Shyamoli)
2. **Show Bangladesh Context** - Routes (Dhaka-Chittagong), Currency (৳), Phone format (+880)
3. **Make it Interactive** - Users should CLICK and EXPLORE, not just watch
4. **Highlight ROI** - Show "You could earn ৳X more per month" messages
5. **Mobile Demo** - Let them scan QR code to try on phone
6. **Comparison Mode** - Show "Before Pothik vs After Pothik" side-by-side
7. **Success Stories** - Embed testimonials throughout demo
8. **Live Chat** - "Questions? Chat with us" button during demo

---

## 📁 Files Needed:

1. `demo.html` - Demo landing page with role selection
2. `demo-admin.html` - Full admin dashboard demo
3. `demo-agent.html` - Agent portal demo
4. `demo-passenger.html` - Passenger booking flow demo
5. `demo-data.js` - Pre-populated demo data
6. `demo-styles.css` - Demo-specific styling
7. `demo-tooltips.js` - Interactive guidance system

---

**Status:** Ready for Implementation
**Priority:** HIGH - Critical for converting landing page visitors
**Estimated Dev Time:** 2-3 weeks for full interactive demo
**ROI:** High - Interactive demos increase conversion by 40-60%

---

Let me know if you'd like me to start building any specific part of this demo system!
