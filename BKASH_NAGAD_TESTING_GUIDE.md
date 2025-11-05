# Bkash & Nagad Payment Testing Guide
## SSL Commerz Sandbox Testing

**Last Updated:** October 15, 2025
**Status:** Payment methods enabled (Bkash, Nagad, Visa, Mastercard, Amex)

---

## What's Been Enabled

Your payment integration now supports **multiple payment methods** through SSL Commerz:

```javascript
// backend/server.js line 2258
multi_card_name: 'bkash,nagad,visa,master,amex'
```

This means when a user clicks "Pay Now", SSL Commerz will show options for:
- **Bkash** (mobile financial service)
- **Nagad** (mobile financial service)
- **Visa** (credit/debit cards)
- **Mastercard** (credit/debit cards)
- **American Express** (credit/debit cards)

---

## Prerequisites

Before testing, ensure:

1. **Backend server is running:**
   ```bash
   cd backend
   npm run dev
   ```
   Server should be running on `http://localhost:5000`

2. **SSL Commerz sandbox credentials are configured:**
   - Check `backend/.env` file
   - `SSLCOMMERZ_STORE_ID` should be set
   - `SSLCOMMERZ_STORE_PASSWORD` should be set
   - `SSLCOMMERZ_IS_SANDBOX=true` (for testing)

3. **You have a test user account:**
   - Registered user in the BusOps system
   - Logged in with a valid JWT token

4. **You have an unpaid booking:**
   - Created a booking for a trip
   - Payment status is "pending" or "unpaid"

---

## Step-by-Step Testing Guide

### Step 1: Create a Test Booking

1. **Open the passenger frontend:**
   - Open `frontend/index.html` in your browser
   - Login with your test account

2. **Search for a trip:**
   - Origin: Dhaka
   - Destination: Chittagong (or any available route)
   - Click "Search Trips"

3. **Select a trip and seats:**
   - Click "View Seats" on any trip
   - Select 1-2 seats (e.g., A1, A2)
   - Click "Confirm Booking"

4. **Fill in passenger details:**
   - Enter name, phone, email
   - Click "Create Booking"

5. **Verify booking created:**
   - You should see booking confirmation
   - Note the **booking reference** (e.g., `BUS-XXXXXXXXXXXX`)
   - Payment status should show **"pending"** or **"unpaid"**
   - You should see a yellow "Payment Pending" box with **"Pay Now" button**

---

### Step 2: Initiate Payment

6. **Click "Pay Now" button:**
   - This will call `/api/payment/initiate` endpoint
   - You should see a message: "Redirecting to payment gateway..."

7. **You will be redirected to SSL Commerz sandbox:**
   - URL will be something like: `https://sandbox.sslcommerz.com/gwprocess/...`
   - **This is the SSL Commerz payment page**

---

### Step 3: Test Bkash Payment

8. **On SSL Commerz payment page:**
   - You should see multiple payment options
   - **Click on "Bkash" icon/button**

9. **Bkash sandbox page will load:**
   - You'll see a Bkash-branded payment interface
   - This is SSL Commerz's **simulation** of Bkash

10. **Enter test credentials:**

    For **Bkash Sandbox Testing**, SSL Commerz provides test numbers:

    | Field | Test Value |
    |-------|------------|
    | **Mobile Number** | `01XXXXXXXXX` (any 11-digit number) |
    | **PIN/OTP** | Any 4-6 digit number (e.g., `1234`) |

    **Note:** In sandbox mode, any mobile number and PIN will work because SSL Commerz simulates the payment.

11. **Complete the payment:**
    - Enter the test mobile number
    - Enter any PIN (e.g., `1234`)
    - Click "Confirm" or "Pay"
    - **SSL Commerz will simulate a successful Bkash payment**

12. **You will be redirected back to your app:**
    - Success URL: `frontend/payment-success.html`
    - You should see: "Payment Successful!"
    - Booking reference and payment ID will be displayed

---

### Step 4: Test Nagad Payment

13. **Create another unpaid booking** (follow Step 1 again)

14. **Click "Pay Now" button** (Step 2)

15. **On SSL Commerz payment page:**
    - **Click on "Nagad" icon/button**

16. **Nagad sandbox page will load:**
    - You'll see a Nagad-branded payment interface
    - This is SSL Commerz's **simulation** of Nagad

17. **Enter test credentials:**

    For **Nagad Sandbox Testing**, SSL Commerz provides test numbers:

    | Field | Test Value |
    |-------|------------|
    | **Mobile Number** | `01XXXXXXXXX` (any 11-digit number) |
    | **PIN/OTP** | Any 4-6 digit number (e.g., `5678`) |

    **Note:** In sandbox mode, any mobile number and PIN will work.

18. **Complete the payment:**
    - Enter the test mobile number
    - Enter any PIN (e.g., `5678`)
    - Click "Confirm" or "Pay"
    - **SSL Commerz will simulate a successful Nagad payment**

19. **You will be redirected back to your app:**
    - Success URL: `frontend/payment-success.html`
    - You should see: "Payment Successful!"

---

### Step 5: Test Card Payments (Visa/Mastercard)

20. **Create another unpaid booking** (optional, for testing cards)

21. **Click "Pay Now" button**

22. **On SSL Commerz payment page:**
    - **Click on "Visa" or "Mastercard" icon**

23. **Enter SSL Commerz test card details:**

    | Card Type | Card Number | CVV | Expiry | Name |
    |-----------|-------------|-----|--------|------|
    | **Visa** | `4111111111111111` | `123` | Any future date | Any name |
    | **Mastercard** | `5555555555554444` | `123` | Any future date | Any name |

    These are **universal test card numbers** for sandbox testing.

24. **Complete the payment:**
    - Click "Pay Now"
    - **SSL Commerz will simulate a successful card payment**

25. **You will be redirected back to your app:**
    - Success URL: `frontend/payment-success.html`

---

## Verification Steps

### Check Payment in Database

After each successful payment, verify in PostgreSQL:

```sql
-- Check payment record
SELECT payment_id, booking_reference, amount, status, payment_method, card_type
FROM payments
WHERE booking_reference = 'BUS-XXXXXXXXXXXX';

-- Check booking payment status
SELECT booking_reference, payment_status, payment_method, total_price
FROM bookings
WHERE booking_reference = 'BUS-XXXXXXXXXXXX';
```

**Expected Results:**
- `payments.status` should be **"completed"**
- `payments.payment_method` should show:
  - **"bKash"** or **"bkash"** (for Bkash payments)
  - **"nagad"** (for Nagad payments)
  - **"visa"**, **"master"**, **"amex"** (for card payments)
- `bookings.payment_status` should be **"paid"**
- `bookings.payment_method` should match the gateway type

### Check Backend Logs

Your server should log payment success:

```bash
# In your terminal where backend is running:
Payment success callback received: { tran_id: 'PAY-...', val_id: '...', amount: '700.00' }
Payment completed successfully for booking: BUS-XXXXXXXXXXXX
```

### Check Frontend Payment History

1. Go to **"My Bookings"** page in your frontend
2. You should see the booking with:
   - Payment Status: **"paid"**
   - **No "Pay Now" button** (since it's already paid)

---

## Test Payment Failure

To test failed payments:

1. **Initiate payment** (click "Pay Now")
2. **On SSL Commerz payment page:**
   - Click "Cancel" or "Go Back" button
   - **OR** click "Fail Transaction" (if available in sandbox)

3. **You will be redirected to:**
   - Fail URL: `frontend/payment-failed.html`
   - You should see: "Payment Failed" message

4. **Verify in database:**
   ```sql
   SELECT payment_id, status, error_message
   FROM payments
   WHERE booking_reference = 'BUS-XXXXXXXXXXXX';
   ```
   - `status` should be **"failed"** or **"cancelled"**
   - `bookings.payment_status` should still be **"pending"** (not paid)

5. **User can retry payment:**
   - Go back to "My Bookings"
   - Click "Pay Now" again
   - Try payment again

---

## Common Issues & Troubleshooting

### Issue 1: "Payment initiation failed"

**Symptoms:**
- Clicking "Pay Now" doesn't redirect to SSL Commerz
- Error message in frontend

**Fix:**
1. Check backend logs for errors
2. Verify `.env` file has correct SSL Commerz credentials
3. Ensure `SSLCOMMERZ_IS_SANDBOX=true`
4. Restart backend server: `npm run dev`

### Issue 2: Bkash/Nagad options not showing

**Symptoms:**
- Only card options visible on SSL Commerz page
- No Bkash/Nagad icons

**Possible Causes:**
1. **Your SSL Commerz sandbox account doesn't have Bkash/Nagad enabled**
   - Contact SSL Commerz support
   - Request Bkash & Nagad to be enabled for your sandbox store

2. **Check backend code:**
   ```javascript
   // Ensure this line exists in server.js (line 2258):
   multi_card_name: 'bkash,nagad,visa,master,amex'
   ```

3. **SSL Commerz sandbox limitations:**
   - Bkash/Nagad may only be available in **production mode**
   - Some sandbox accounts only support card payments
   - Verify with SSL Commerz documentation

### Issue 3: Payment succeeds but booking not updated

**Symptoms:**
- Payment shows "completed" in payments table
- But `bookings.payment_status` is still "pending"

**Fix:**
1. Check payment success callback endpoint:
   ```bash
   POST /api/payment/success
   ```
2. Check backend logs for errors
3. Verify booking update query in `server.js` line 2236-2240

### Issue 4: Redirect URL not working

**Symptoms:**
- After payment, browser shows "Cannot GET /payment-success"

**Fix:**
1. Check `.env` file URLs:
   ```env
   FRONTEND_SUCCESS_URL=file:///C:/Users/mrgee/OneDrive/Desktop/BusOps%20SaaS/frontend/payment-success.html
   FRONTEND_FAIL_URL=file:///C:/Users/mrgee/OneDrive/Desktop/BusOps%20SaaS/frontend/payment-failed.html
   ```
2. Ensure URLs use `file://` protocol (for local testing)
3. For production, use `https://yourdomain.com/payment-success.html`

---

## Production Testing (When You Go Live)

When you're ready to test with **real Bkash/Nagad accounts**:

1. **Switch to production mode:**
   ```env
   SSLCOMMERZ_IS_SANDBOX=false
   SSLCOMMERZ_STORE_ID=your_production_store_id
   SSLCOMMERZ_STORE_PASSWORD=your_production_password
   ```

2. **Update frontend URLs:**
   ```env
   FRONTEND_SUCCESS_URL=https://yourdomain.com/payment-success.html
   FRONTEND_FAIL_URL=https://yourdomain.com/payment-failed.html
   ```

3. **Use real Bkash/Nagad accounts:**
   - Real mobile numbers
   - Real PINs
   - **Real money will be charged!**

4. **Start with small amounts:**
   - Test with 10-20 BDT bookings first
   - Verify payments are working correctly
   - Then enable for real users

---

## Expected Payment Flow (Summary)

1. **User creates booking** → Booking status: "confirmed", Payment status: "pending"
2. **User clicks "Pay Now"** → Backend calls SSL Commerz API
3. **Redirect to SSL Commerz** → User sees payment options (Bkash, Nagad, Cards)
4. **User selects Bkash/Nagad** → Enters mobile number + PIN (sandbox: any values work)
5. **Payment processed** → SSL Commerz validates payment
6. **Redirect to success page** → Backend updates `payments` and `bookings` tables
7. **Booking paid** → Payment status: "paid", Booking status: "confirmed"

---

## Next Steps

After successful testing:

1. **Test all payment methods:**
   - ✅ Bkash
   - ✅ Nagad
   - ✅ Visa
   - ✅ Mastercard
   - ✅ Amex (if needed)

2. **Test failure scenarios:**
   - ✅ Payment cancelled by user
   - ✅ Payment failed (network error)
   - ✅ Payment timeout

3. **Test edge cases:**
   - ✅ Double payment prevention (user clicks "Pay Now" twice)
   - ✅ Expired bookings (can't pay after departure time)
   - ✅ Already paid bookings (no "Pay Now" button)

4. **Production readiness:**
   - Get production SSL Commerz credentials
   - Update `.env` with production values
   - Deploy to production server
   - Test with real Bkash/Nagad accounts

---

## Contact SSL Commerz Support

If Bkash/Nagad options are not showing in sandbox:

**SSL Commerz Support:**
- Website: https://sslcommerz.com
- Email: support@sslcommerz.com
- Phone: +880-2-55012122

**Ask them to enable:**
- Bkash payment gateway (sandbox)
- Nagad payment gateway (sandbox)
- Provide your Store ID

---

**Happy Testing!** 🚀

If you encounter any issues not covered here, check:
1. Backend server logs (terminal)
2. Browser console (F12 → Console tab)
3. PostgreSQL database (payment and booking records)
4. SSL Commerz dashboard (transaction logs)
