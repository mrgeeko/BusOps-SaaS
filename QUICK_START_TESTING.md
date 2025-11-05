# 🚀 Quick Start - Payment Integration Testing

## ✅ Status
- **Backend Server:** Running on http://localhost:5000
- **Frontend:** Ready at `index.html`
- **Payment System:** Fully integrated ✓

---

## 📋 MANUAL TESTING (Recommended)

### Step 1: Open Frontend
1. **Open**: `C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\frontend\index.html`
2. Double-click to open in your browser

### Step 2: Create Account
1. Click "Login / Register"
2. Switch to "Register" tab
3. Fill in:
   - Full Name: Test User
   - Email: test@example.com
   - Phone: 01712345678
   - Password: password123
4. Click "Register"
5. You'll be logged in automatically ✓

### Step 3: Search for Trips
1. Click "Search Trips"
2. From: Dhaka
3. To: Chittagong
4. Click "Search"
5. You'll see 3 available trips

### Step 4: Book a Trip
1. Click "Select Seats" on any trip
2. Click on 2 seats (they'll turn green)
3. Click "Proceed to Book"
4. Passenger details will be pre-filled
5. Click "Confirm Booking"

###  Step 5: PAY NOW! 💳
**This is where the magic happens!**

After booking, you'll see:
- ✅ Booking Confirmed!
- ⚠️ **Payment Pending** warning box
- **[💳 Pay Now (XXX BDT)]** button

1. Click the **"Pay Now"** button
2. You'll be redirected to SSL Commerz Sandbox
3. Enter test card:
   - **Card Number:** 4111 1111 1111 1111
   - **CVV:** 123
   - **Expiry:** 12/26
4. Click Submit
5. Click "Success" on confirmation page
6. You'll be redirected back to payment-success.html
7. See your payment confirmation! ✓

### Step 6: Verify Payment
1. Click "View My Bookings"
2. Your booking now shows:
   - Payment status: **paid** ✓ (green badge)
   - No "Pay Now" button (already paid)

---

## 🎯 ALTERNATIVE: Test from My Bookings

If you already have unpaid bookings:

1. Open `index.html`
2. Login with existing account
3. Click "My Bookings"
4. Find booking with **pending** payment status
5. Click **"Pay Now (XXX BDT)"** button
6. Complete payment on SSL Commerz
7. Done!

---

## 🧪 Test Card Details

### SSL Commerz Sandbox Cards:
```
VISA:
Card Number: 4111 1111 1111 1111
CVV: 123
Expiry: Any future date (e.g., 12/26)

Mastercard:
Card Number: 5555 5555 5555 4444
CVV: 123
Expiry: 12/26

American Express:
Card Number: 3782 8224 6310 005
CVV: 1234
Expiry: 12/26
```

---

## 📸 What You'll See

### 1. After Booking (Success Page):
```
┌────────────────────────────────────┐
│   ✅ Booking Confirmed!           │
├────────────────────────────────────┤
│ Booking Reference: BUS-XXX-YYY     │
│ Payment Status: pending  ⚠️        │
│                                    │
│  ⚠️ Payment Pending                │
│  Complete your payment now         │
│                                    │
│  [ 💳 Pay Now (1300 BDT) ]         │
└────────────────────────────────────┘
```

### 2. My Bookings - Unpaid:
```
┌─────────────────────────────────────┐
│ 📝 BUS-XXX-YYY    [confirmed]       │
├─────────────────────────────────────┤
│ Dhaka → Chittagong                  │
│ 💳 Payment: [pending]  ⚠️           │
│                                     │
│  [ 💳 Pay Now (1300 BDT) ]          │
└─────────────────────────────────────┘
```

### 3. My Bookings - Paid:
```
┌─────────────────────────────────────┐
│ 📝 BUS-XXX-YYY    [confirmed]       │
├─────────────────────────────────────┤
│ Dhaka → Chittagong                  │
│ 💳 Payment: [paid]  ✓               │
│                                     │
│ (No payment button - already paid)  │
└─────────────────────────────────────┘
```

### 4. Payment Success Page:
```
┌────────────────────────────────┐
│         ✓                      │
│    [Animated Success]          │
│                                │
│  Payment Successful!           │
│                                │
│  Booking Ref: BUS-XXX          │
│  Payment ID: PAY-UUID          │
│  Amount: BDT 1300.00           │
│  Method: VISA                  │
│                                │
│  [View My Bookings]            │
│  [Book Another Ticket]         │
└────────────────────────────────┘
```

---

## 🔍 Troubleshooting

### Issue: "Not Authenticated" Error
**Fix:** Login first, then try payment

### Issue: "Booking Already Paid"
**Fix:** This is correct! Each booking can only be paid once. Create a new booking.

### Issue: Payment Page Won't Load
**Check:**
1. Server is running (should see in console)
2. Browser console for errors (F12)
3. Token in localStorage (F12 → Application → Local Storage)

### Issue: Redirect Not Working
**This is normal for file:// protocol!**
You can still test by:
1. Opening `payment-success.html` manually
2. It will show verification UI

---

## 🎉 SUCCESS CRITERIA

You've successfully tested when:
- ✅ Can create booking
- ✅ See "Pay Now" button after booking
- ✅ Click "Pay Now" redirects to SSL Commerz
- ✅ Can enter test card details
- ✅ Payment redirects to success page
- ✅ Booking shows "paid" status in My Bookings
- ✅ "Pay Now" button disappears after payment

---

## 📊 Check Database

Want to see the data? Run these queries in pgAdmin:

```sql
-- View all payments
SELECT
    payment_id,
    booking_reference,
    amount,
    status,
    payment_method,
    completed_at
FROM payments
ORDER BY initiated_at DESC
LIMIT 10;

-- View unpaid bookings
SELECT
    booking_reference,
    passenger_name,
    total_price,
    payment_status
FROM bookings
WHERE payment_status = 'pending'
LIMIT 10;

-- View paid bookings
SELECT
    booking_reference,
    passenger_name,
    total_price,
    payment_status
FROM bookings
WHERE payment_status = 'paid'
LIMIT 10;
```

---

## 🎯 Complete Feature List

What's working:
- ✅ Payment button on booking confirmation
- ✅ Payment button in My Bookings
- ✅ SSL Commerz integration
- ✅ Payment status tracking
- ✅ Payment history
- ✅ Success/failure pages
- ✅ Prevents duplicate payments
- ✅ Admin payment dashboard
- ✅ Card details masking
- ✅ Complete audit trail

---

## 🚀 READY TO TEST!

1. Open: `frontend/index.html`
2. Register/Login
3. Book a trip
4. Click "Pay Now"
5. Use test card
6. See success!

**That's it! The payment system is fully functional!** 🎉
