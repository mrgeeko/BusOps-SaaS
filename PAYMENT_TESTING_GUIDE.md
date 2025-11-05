# BusOps Payment Integration - Testing Guide

## Overview
This guide will walk you through testing the complete payment integration with SSL Commerz sandbox.

## Prerequisites

- Backend server running on http://localhost:5000
- PostgreSQL database running
- Frontend files accessible via file:// or local server

## Step-by-Step Testing

### 1. Start the Backend Server

```bash
cd "C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\backend"
npm run dev
```

**Expected Output:**
```
✅ BusOps Backend Server running!
📍 URL: http://localhost:5000
✅ Successfully connected to PostgreSQL database!
```

---

### 2. Register/Login as User

**Option A: Open Main Application**
1. Navigate to `C:\Users\mrgee\OneDrive\Desktop\BusOps SaaS\frontend\index.html`
2. Double-click to open in browser

**Option B: Create User via API**
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d "{
    \"full_name\": \"Test User\",
    \"email\": \"testuser@busops.com\",
    \"phone\": \"01712345678\",
    \"password\": \"password123\"
  }"
```

**Save the token** from the response for later use.

---

### 3. Create a Booking

**Via Frontend:**
1. Click "Search Trips"
2. Select:
   - From: Dhaka
   - To: Chittagong
3. Click "Search"
4. Choose any trip and click "Select Seats"
5. Select 1 or 2 seats
6. Click "Proceed to Book"
7. Fill in passenger details (pre-filled from profile)
8. Click "Confirm Booking"
9. **COPY THE BOOKING REFERENCE** (e.g., BUS-XXXX-YYYY)

**Via API:**
```bash
curl -X POST http://localhost:5000/api/bookings \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d "{
    \"trip_id\": 2,
    \"seat_ids\": [1, 2],
    \"passenger_name\": \"Test User\",
    \"passenger_phone\": \"01712345678\",
    \"passenger_email\": \"test@busops.com\",
    \"payment_method\": \"online\"
  }"
```

**Save the booking_reference** from the response.

---

### 4. Initiate Payment

**Method 1: Via Main App (Recommended)**
1. After booking confirmation, you'll see a "Pay Now" button
2. Click the "Pay Now" button
3. You'll be redirected to SSL Commerz sandbox

**Method 2: Via My Bookings Page**
1. Click "My Bookings" in navigation
2. Find your booking with "pending" payment status
3. Click "Pay Now" button

**Method 3: Via Payment Test Page**
1. Open `payment-test.html` in browser
2. Enter your booking reference
3. Click "Initiate Payment"
4. Wait for redirect to SSL Commerz

**Method 4: Via API**
```bash
curl -X POST http://localhost:5000/api/payment/initiate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d "{
    \"booking_reference\": \"BUS-XXXX-YYYY\"
  }"
```

Expected Response:
```json
{
  "success": true,
  "message": "Payment session initiated",
  "payment_id": "PAY-uuid-here",
  "gateway_url": "https://sandbox.sslcommerz.com/gwprocess/...",
  "session_key": "ABC123..."
}
```

---

### 5. Complete Payment on SSL Commerz Sandbox

You'll be redirected to SSL Commerz Sandbox payment page.

**Test Card Details:**
```
Card Number: 4111 1111 1111 1111
CVV: 123
Expiry: 12/26 (any future date)
Card Holder: Test User
```

**Alternative Test Cards:**
- VISA: 4111111111111111
- Mastercard: 5555555555554444
- AMEX: 378282246310005

**On SSL Commerz Page:**
1. Enter test card details
2. Click "Submit"
3. On confirmation page, click "Success" or "Fail" (for testing)

---

### 6. Verify Payment Success

**Automatic Redirect:**
After clicking "Success" on SSL Commerz, you should be redirected to:
```
file:///C:/Users/mrgee/OneDrive/Desktop/BusOps%20SaaS/frontend/payment-success.html?reference=BUS-XXX&payment_id=PAY-XXX
```

**Success Page Shows:**
- ✓ Success icon with animation
- Booking Reference
- Payment ID
- Amount Paid
- Payment Method
- Transaction Date

**Buttons Available:**
- "View My Bookings" → See your booking with "paid" status
- "Book Another Ticket" → Return to home

---

### 7. Verify Payment in Database

**Check Payment Record:**
```sql
SELECT
    payment_id,
    booking_reference,
    amount,
    status,
    payment_method,
    card_type,
    card_last_four,
    initiated_at,
    completed_at
FROM payments
WHERE booking_reference = 'YOUR_BOOKING_REFERENCE';
```

**Expected Result:**
```
status: 'completed'
payment_method: 'VISA' (or card type used)
completed_at: (timestamp)
```

**Check Booking Status:**
```sql
SELECT
    booking_reference,
    booking_status,
    payment_status,
    total_price
FROM bookings
WHERE booking_reference = 'YOUR_BOOKING_REFERENCE'
LIMIT 1;
```

**Expected Result:**
```
booking_status: 'confirmed'
payment_status: 'paid'
```

---

### 8. View Payment History

**Via Payment Test Page:**
1. Open `payment-test.html`
2. Click "Load Payment History"
3. See list of all your payments with:
   - Route information
   - Payment status
   - Amount
   - Card details (masked)

**Via API:**
```bash
curl -X GET http://localhost:5000/api/payments/my \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

### 9. Admin Payment Verification

**Login as Admin:**
1. Open `admin-login.html`
2. Login with admin credentials
3. Navigate to "Bookings" tab

**Check Admin Payments View:**
```bash
curl -X GET "http://localhost:5000/api/admin/payments" \
  -H "Authorization: Bearer ADMIN_TOKEN"
```

**Filter by Status:**
```bash
curl -X GET "http://localhost:5000/api/admin/payments?status=completed" \
  -H "Authorization: Bearer ADMIN_TOKEN"
```

**Expected Admin View:**
- All payments from all users
- Payment status badges
- Filter options
- Full payment details

---

## Testing Failure Scenarios

### Test Payment Failure

**On SSL Commerz page:**
1. Complete test card details
2. Click "Fail" button instead of "Success"
3. Should redirect to `payment-failed.html`

**Failure Page Shows:**
- ✗ Error icon
- Error message
- Common failure reasons
- "Try Payment Again" button
- "Back to Home" button

**Verify in Database:**
```sql
SELECT status, error_message FROM payments WHERE payment_id = 'YOUR_PAYMENT_ID';
```

Expected: `status = 'failed'`

---

### Test Payment Cancellation

**On SSL Commerz page:**
1. Click "Cancel" or close the payment window
2. Should redirect to main app

**Verify in Database:**
```sql
SELECT status FROM payments WHERE payment_id = 'YOUR_PAYMENT_ID';
```

Expected: `status = 'cancelled'`

---

## Common Issues & Solutions

### Issue 1: "Not Authenticated" Error
**Solution:** Check localStorage for `busops_token`:
```javascript
console.log(localStorage.getItem('busops_token'));
```
If null, login again.

### Issue 2: Payment Initiated but No Redirect
**Check:**
1. Browser console for errors
2. Network tab for failed requests
3. Server logs for SSL Commerz errors

**Common Cause:** SSL Commerz sandbox credentials incorrect in .env

### Issue 3: Redirect to Wrong URL
**Check `.env` file:**
```env
FRONTEND_SUCCESS_URL=file:///C:/Users/mrgee/OneDrive/Desktop/BusOps%20SaaS/frontend/payment-success.html
FRONTEND_FAIL_URL=file:///C:/Users/mrgee/OneDrive/Desktop/BusOps%20SaaS/frontend/payment-failed.html
```

### Issue 4: "Booking Not Found"
**Verify:**
1. Booking reference is correct
2. Booking exists in database
3. User owns the booking

### Issue 5: "Payment Already Completed"
**This is correct behavior!**
Each booking can only be paid once. Create a new booking to test again.

---

## API Endpoints Summary

### Payment Endpoints:
```
POST   /api/payment/initiate         # Start payment
POST   /api/payment/success          # SSL Commerz callback (success)
POST   /api/payment/fail             # SSL Commerz callback (failure)
POST   /api/payment/cancel           # SSL Commerz callback (cancel)
POST   /api/payment/ipn              # Instant Payment Notification
GET    /api/payment/verify/:id       # Verify payment status
GET    /api/payments/my              # User's payment history
GET    /api/admin/payments           # Admin: All payments
```

### Request/Response Examples:

**Initiate Payment:**
```bash
# Request
POST /api/payment/initiate
Authorization: Bearer TOKEN
Content-Type: application/json

{
  "booking_reference": "BUS-XXX-YYY"
}

# Response
{
  "success": true,
  "payment_id": "PAY-uuid",
  "gateway_url": "https://sandbox.sslcommerz.com/...",
  "session_key": "sessionkey123"
}
```

**Verify Payment:**
```bash
# Request
GET /api/payment/verify/PAY-uuid
Authorization: Bearer TOKEN

# Response
{
  "success": true,
  "payment": {
    "payment_id": "PAY-uuid",
    "booking_reference": "BUS-XXX",
    "amount": "1200.00",
    "status": "completed",
    "card_type": "VISA",
    "card_last_four": "1111",
    ...
  }
}
```

---

## Testing Checklist

- [ ] User can register/login
- [ ] User can search trips
- [ ] User can select seats
- [ ] User can create booking
- [ ] Booking shows "Pay Now" button
- [ ] Payment initiates successfully
- [ ] Redirects to SSL Commerz
- [ ] Can complete payment with test card
- [ ] Redirects to success page
- [ ] Payment status updates to "completed"
- [ ] Booking payment_status updates to "paid"
- [ ] Payment history shows transaction
- [ ] Admin can view all payments
- [ ] Failed payment redirects correctly
- [ ] Cancelled payment updates status
- [ ] Cannot pay twice for same booking
- [ ] Payment verification endpoint works
- [ ] IPN endpoint receives webhooks

---

## Production Deployment Notes

Before going live:

1. **Update .env:**
   ```env
   SSLCOMMERZ_IS_LIVE=true
   SSLCOMMERZ_STORE_ID=your_live_store_id
   SSLCOMMERZ_STORE_PASSWORD=your_live_password
   ```

2. **Update Frontend URLs:**
   ```env
   FRONTEND_URL=https://yourdomain.com
   FRONTEND_SUCCESS_URL=https://yourdomain.com/payment-success
   FRONTEND_FAIL_URL=https://yourdomain.com/payment-failed
   ```

3. **Enable HTTPS** for all payment callbacks

4. **Test with real cards** in staging environment first

5. **Monitor IPN logs** for webhook delivery

6. **Set up email notifications** for payment confirmation

---

## Support & Resources

- **SSL Commerz Docs:** https://developer.sslcommerz.com/
- **Test Cards:** https://developer.sslcommerz.com/doc/v4/#test-information
- **Backend Server Logs:** Check console for errors
- **Database Logs:** Monitor payments table for status changes

---

**Happy Testing! 🎉**

For issues or questions, check the server logs and database records first.
