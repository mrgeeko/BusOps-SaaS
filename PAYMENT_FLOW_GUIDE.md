# BusOps Payment Flow Guide

## Complete Card Payment Flow (Updated)

This guide explains how card payments work in BusOps using SSL Commerz payment gateway.

---

## Payment Options Available

### 1. **Online Payment** (Recommended)
- **Payment Methods Supported:**
  - Credit/Debit Cards (Visa, Mastercard, American Express)
  - bKash Mobile Banking
  - Nagad Mobile Banking
  - Other SSL Commerz supported methods
- **Process:** Pay immediately via SSL Commerz gateway
- **Status:** Payment confirmed within seconds
- **Receipt:** Digital receipt with transaction details

### 2. **Cash Payment**
- **Process:** Pay at bus counter before departure
- **Status:** Marked as pending until payment confirmed by staff
- **Use Case:** For passengers who prefer cash transactions

---

## Step-by-Step Payment Flow

### For Passengers (Frontend)

#### Step 1: Search and Select Trip
1. Open BusOps website
2. Search for trips (origin, destination, date)
3. Browse available trips
4. Click "Select Seats" on desired trip

#### Step 2: Select Seats
1. View seat layout
2. Click on available seats to select
3. Review selected seats and total price
4. Click "Proceed to Book"

#### Step 3: Enter Passenger Details
1. Enter passenger information:
   - Name (pre-filled from profile)
   - Phone number
   - Email address
2. **Select Payment Method:**
   - **"Online Payment (Card/bKash/Nagad)"** - For immediate payment
   - **"Cash (Pay at Counter)"** - For counter payment
3. Click "Confirm Booking"

#### Step 4: Booking Confirmation
After successful booking, you'll see:
- Booking reference number (e.g., `BUS-87BC77749F91`)
- Trip details (route, bus, departure time)
- Seat numbers
- Total amount
- Payment status: **Pending**

**For Online Payment bookings:**
- A yellow alert box appears: "⚠️ Payment Pending"
- A button: "💳 Pay Now (XXX BDT)"

#### Step 5: Complete Payment (Online Payment Only)
1. Click "💳 Pay Now" button
2. You'll be redirected to **SSL Commerz Payment Gateway**
3. On SSL Commerz page, choose your payment method:
   - **Card Payment:**
     - Click "Credit/Debit Card"
     - Enter card number, expiry date, CVV
     - Complete 3D Secure verification if required
   - **bKash:**
     - Click "bKash"
     - Enter bKash mobile number
     - Approve payment in bKash app
   - **Nagad:**
     - Click "Nagad"
     - Enter Nagad mobile number
     - Approve payment in Nagad app
4. Complete payment authentication
5. You'll be redirected back to BusOps

#### Step 6: Payment Confirmation
After successful payment:
- Payment status changes to: **Paid ✅**
- You can view your booking in "My Bookings"
- Payment method will be displayed with icon (e.g., 💳 Visa, 📱 bKash)
- For cards: Last 4 digits shown (e.g., •••• 1234)

---

## Viewing Your Bookings

### My Bookings Page
1. Click "My Bookings" in navigation
2. View all your bookings with:
   - Booking reference
   - Route and trip details
   - Seat numbers
   - Payment status with icons:
     - ✅ Paid (Green)
     - ⏳ Pending (Yellow)
   - Payment method (for paid bookings):
     - 💳 Visa
     - 💳 Mastercard
     - 💳 Amex
     - 📱 bKash
     - 📱 Nagad
     - 💵 Cash

### Pay Pending Bookings
If you have unpaid bookings:
1. Go to "My Bookings"
2. Find the booking with "⏳ Pending" status
3. Click "💳 Pay Now" button
4. Complete payment via SSL Commerz

---

## Backend Payment Processing

### Payment Initiation (`/api/payment/initiate`)

**Endpoint:** `POST /api/payment/initiate`

**Request:**
```json
{
  "booking_reference": "BUS-87BC77749F91"
}
```

**Backend Process:**
1. Verify user authentication (JWT token)
2. Fetch booking details from database
3. Validate booking:
   - Booking exists
   - Belongs to authenticated user
   - Payment not already completed
4. Generate unique payment ID (UUID)
5. Create payment record in database (status: `pending`)
6. Prepare SSL Commerz payment data:
   ```javascript
   {
     total_amount: booking.total_price,
     currency: 'BDT',
     tran_id: payment_id,
     product_name: `Bus Ticket - ${origin} to ${destination}`,
     cus_name: passenger_name,
     cus_email: passenger_email,
     // Payment method options
     multi_card_name: 'bkash,nagad,visa,master,amex'
   }
   ```
7. Initialize payment with SSL Commerz API
8. Return gateway URL to frontend

**Response:**
```json
{
  "success": true,
  "payment_id": "uuid-v4-payment-id",
  "gateway_url": "https://sandbox.sslcommerz.com/gwprocess/v4/..."
}
```

### Payment Callbacks

#### 1. Success Callback (`/payment/success`)
- **Triggered:** When payment is successful
- **Process:**
  1. Receive payment data from SSL Commerz
  2. Validate transaction with SSL Commerz API
  3. Update payment record:
     - Status: `completed`
     - Transaction ID
     - Card type (if card payment)
     - Card last 4 digits (if card payment)
     - Payment method
     - Amount paid
     - Gateway response
  4. Update booking payment status: `paid`
  5. Redirect user to success page

#### 2. Fail Callback (`/payment/fail`)
- **Triggered:** When payment fails
- **Process:**
  1. Update payment record: status = `failed`
  2. Log failure reason
  3. Redirect user to failure page with error message

#### 3. Cancel Callback (`/payment/cancel`)
- **Triggered:** When user cancels payment
- **Process:**
  1. Update payment record: status = `cancelled`
  2. Keep booking as pending
  3. Redirect user to booking page

#### 4. IPN (Instant Payment Notification)
- **Endpoint:** `/payment/ipn`
- **Purpose:** Server-to-server notification from SSL Commerz
- **Process:**
  1. Receive POST data from SSL Commerz
  2. Validate transaction
  3. Update payment and booking status
  4. Store complete transaction details
  5. Send response to SSL Commerz

---

## Payment Data Storage

### Payments Table Schema
```sql
CREATE TABLE payments (
    id SERIAL PRIMARY KEY,
    payment_id VARCHAR(255) UNIQUE NOT NULL,
    booking_reference VARCHAR(50) NOT NULL,
    user_id INTEGER NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'BDT',
    payment_method VARCHAR(50),
    card_type VARCHAR(50),              -- NEW: visa, master, amex
    card_last_four VARCHAR(4),          -- NEW: Last 4 digits (PCI compliant)
    status VARCHAR(20) DEFAULT 'pending',
    transaction_id VARCHAR(255),
    gateway_response JSONB,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    FOREIGN KEY (booking_reference) REFERENCES bookings(booking_reference),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
```

### Payment Statuses
- `pending` - Payment initiated, waiting for completion
- `completed` - Payment successful
- `failed` - Payment failed
- `cancelled` - Payment cancelled by user
- `refunded` - Payment refunded (future feature)

---

## SSL Commerz Configuration

### Environment Variables (`.env`)
```bash
# SSL Commerz Sandbox Credentials
SSLCOMMERZ_STORE_ID=your_store_id
SSLCOMMERZ_STORE_PASSWORD=your_store_password
SSLCOMMERZ_IS_LIVE=false

# Payment Callback URLs
PAYMENT_SUCCESS_URL=http://localhost:5000/payment/success
PAYMENT_FAIL_URL=http://localhost:5000/payment/fail
PAYMENT_CANCEL_URL=http://localhost:5000/payment/cancel
PAYMENT_IPN_URL=http://localhost:5000/payment/ipn
```

### Enabled Payment Methods
In `server.js` line 2258:
```javascript
multi_card_name: 'bkash,nagad,visa,master,amex'
```

This enables:
- **visa** - Visa credit/debit cards
- **master** - Mastercard credit/debit cards
- **amex** - American Express cards
- **bkash** - bKash mobile banking
- **nagad** - Nagad mobile banking

---

## Testing Card Payments

### Sandbox Test Credentials

#### Test Cards (SSL Commerz Sandbox)
```
Visa Card:
Card Number: 4111 1111 1111 1111
Expiry: Any future date (e.g., 12/25)
CVV: Any 3 digits (e.g., 123)

Mastercard:
Card Number: 5555 5555 5555 4444
Expiry: Any future date
CVV: Any 3 digits

Amex:
Card Number: 3782 822463 10005
Expiry: Any future date
CVV: Any 4 digits
```

#### Test bKash
```
Mobile Number: 01XXXXXXXXX (any 11-digit number)
OTP: 123456 (in sandbox)
```

#### Test Nagad
```
Mobile Number: 01XXXXXXXXX (any 11-digit number)
OTP: 123456 (in sandbox)
```

### Testing Steps

1. **Create Test Booking:**
   ```bash
   # Login to BusOps
   # Search for a trip
   # Select seats
   # Choose "Online Payment (Card/bKash/Nagad)"
   # Confirm booking
   ```

2. **Test Card Payment:**
   - Click "Pay Now"
   - On SSL Commerz page, select "Credit/Debit Card"
   - Enter test card: `4111 1111 1111 1111`
   - Expiry: `12/25`, CVV: `123`
   - Click Submit
   - Payment should succeed

3. **Test bKash Payment:**
   - Click "Pay Now"
   - Select "bKash"
   - Enter: `01712345678`
   - OTP: `123456`
   - Approve payment

4. **Test Nagad Payment:**
   - Click "Pay Now"
   - Select "Nagad"
   - Enter: `01812345678`
   - OTP: `123456`
   - Approve payment

5. **Verify in Database:**
   ```sql
   SELECT
     payment_id,
     booking_reference,
     amount,
     payment_method,
     card_type,
     card_last_four,
     status
   FROM payments
   WHERE status = 'completed'
   ORDER BY created_at DESC
   LIMIT 5;
   ```

6. **Check Frontend Display:**
   - Go to "My Bookings"
   - Verify payment method icon displays correctly
   - For card payments: Check if card type and last 4 digits show

---

## Enhanced Error Handling

### Frontend Error Messages

#### Payment Initiation Errors
- **404:** "❌ Booking not found. Please check your booking reference."
- **400:** "⚠️ Invalid payment request. Please try again."
- **401:** "🔒 Session expired. Please login again." (auto-redirects to login)
- **409:** "✅ This booking has already been paid."
- **503:** "🔧 Payment gateway is temporarily unavailable. Please try again later."
- **Network Error:** "🌐 Network connection lost. Please check your internet and try again."
- **Timeout:** "⏱️ Request timed out. Please check your connection and try again."

#### Booking Creation Errors
- **400:** "⚠️ Invalid booking details. Please check and try again."
- **401:** "🔒 Session expired. Please login again."
- **409:** "❌ Selected seats are no longer available. Please choose different seats." (auto-refreshes seats)
- **404:** "❌ Trip not found or no longer available."
- **Network Error:** "🌐 Network connection lost. Please check your internet and try again."

### Backend Error Handling
```javascript
// Payment initiation validation
if (!booking) {
  return res.status(404).json({
    success: false,
    message: 'Booking not found'
  });
}

if (booking.user_id !== req.user.id) {
  return res.status(403).json({
    success: false,
    message: 'Unauthorized'
  });
}

if (booking.payment_status === 'paid') {
  return res.status(409).json({
    success: false,
    message: 'This booking has already been paid'
  });
}
```

---

## Payment Method Icons

Visual indicators in "My Bookings":

| Payment Method | Icon | Display |
|----------------|------|---------|
| Visa | 💳 | 💳 Visa |
| Mastercard | 💳 | 💳 Mastercard |
| Amex | 💳 | 💳 Amex |
| bKash | 📱 | 📱 bKash |
| Nagad | 📱 | 📱 Nagad |
| Rocket | 📱 | 📱 Rocket |
| Cash | 💵 | 💵 Cash |
| Online | 🌐 | 🌐 Online |
| Paid | ✅ | ✅ Paid |
| Pending | ⏳ | ⏳ Pending |

---

## Security Considerations

### PCI Compliance
- ✅ **Never store full card numbers** - Only last 4 digits stored
- ✅ **Never store CVV** - Not captured or stored
- ✅ **SSL Commerz handles card data** - PCI DSS compliant gateway
- ✅ **HTTPS required in production** - Encrypted communication
- ✅ **JWT authentication** - All payment endpoints protected

### Data Protection
1. **Card Information:**
   - Full card number: NEVER stored
   - Last 4 digits: Stored for display only
   - CVV: NEVER captured or stored
   - Expiry date: Not stored

2. **Transaction Security:**
   - Unique payment IDs (UUID v4)
   - JWT token validation
   - SSL Commerz validation on callbacks
   - HTTPS in production

3. **User Privacy:**
   - Payments linked to user accounts
   - Only booking owner can initiate payment
   - Payment history access restricted

---

## Production Deployment Checklist

### Before Going Live

1. **SSL Commerz Account:**
   - [ ] Create production SSL Commerz account
   - [ ] Complete KYC verification
   - [ ] Obtain production Store ID and Password
   - [ ] Configure production callback URLs

2. **Environment Configuration:**
   ```bash
   # Update .env for production
   SSLCOMMERZ_STORE_ID=production_store_id
   SSLCOMMERZ_STORE_PASSWORD=production_password
   SSLCOMMERZ_IS_LIVE=true

   PAYMENT_SUCCESS_URL=https://yourdomain.com/payment/success
   PAYMENT_FAIL_URL=https://yourdomain.com/payment/fail
   PAYMENT_CANCEL_URL=https://yourdomain.com/payment/cancel
   PAYMENT_IPN_URL=https://yourdomain.com/payment/ipn
   ```

3. **SSL Certificate:**
   - [ ] Install valid SSL certificate on domain
   - [ ] Force HTTPS redirect
   - [ ] Update callback URLs to use HTTPS

4. **Database:**
   - [ ] Backup database before deployment
   - [ ] Verify payments table indexes
   - [ ] Set up automated backups

5. **Testing:**
   - [ ] Test all payment methods in production
   - [ ] Verify callback URLs are accessible
   - [ ] Test payment failure scenarios
   - [ ] Verify email notifications work
   - [ ] Test refund process (if implemented)

6. **Monitoring:**
   - [ ] Set up payment transaction logging
   - [ ] Configure error alerts
   - [ ] Monitor payment success rates
   - [ ] Track failed transactions

---

## Troubleshooting

### Issue: Payment succeeds but booking not updated

**Cause:** IPN callback not received or failed

**Solution:**
1. Check IPN endpoint is publicly accessible
2. Verify SSL Commerz can reach your server
3. Check IPN handler logs for errors
4. Manually verify and update payment:
   ```sql
   -- Verify payment with SSL Commerz
   -- Then manually update:
   UPDATE payments SET status = 'completed' WHERE payment_id = 'xxx';
   UPDATE bookings SET payment_status = 'paid' WHERE booking_reference = 'xxx';
   ```

### Issue: Payment method not showing correctly

**Cause:** Card type not extracted from SSL Commerz response

**Solution:**
1. Check `gateway_response` JSONB field in payments table
2. Verify SSL Commerz returns card_type in response
3. Update payment success handler to extract card_type
4. Run update query:
   ```sql
   UPDATE payments
   SET
     card_type = gateway_response->>'card_type',
     card_last_four = SUBSTRING(gateway_response->>'card_no', -4)
   WHERE card_type IS NULL AND payment_method = 'online';
   ```

### Issue: Duplicate booking reference error

**Cause:** UUID collision (very rare) or concurrent bookings

**Solution:**
- Already fixed with UUID v4 implementation
- If still occurs, check booking creation code at `server.js:1354`

### Issue: "Payment gateway unavailable"

**Cause:** SSL Commerz API down or network issue

**Solution:**
1. Check SSL Commerz status page
2. Verify SSLCOMMERZ credentials in .env
3. Test API connectivity:
   ```bash
   curl -X POST https://sandbox.sslcommerz.com/gwprocess/v4/api.php \
     -d "store_id=YOUR_STORE_ID" \
     -d "store_passwd=YOUR_PASSWORD" \
     -d "total_amount=100"
   ```
4. Contact SSL Commerz support if persistent

---

## API Endpoints Reference

### Payment Endpoints

#### 1. Initiate Payment
```
POST /api/payment/initiate
Authorization: Bearer <token>
Body: { "booking_reference": "BUS-XXX" }
Response: { "success": true, "payment_id": "uuid", "gateway_url": "https://..." }
```

#### 2. Payment Success (Callback)
```
POST /payment/success
Body: SSL Commerz response data
Redirects to: /payment-success.html
```

#### 3. Payment Fail (Callback)
```
POST /payment/fail
Body: SSL Commerz response data
Redirects to: /payment-failure.html
```

#### 4. Payment Cancel (Callback)
```
POST /payment/cancel
Body: SSL Commerz response data
Redirects to: /payment-cancelled.html
```

#### 5. IPN (Server-to-Server)
```
POST /payment/ipn
Body: SSL Commerz IPN data
Response: { "status": "OK" }
```

#### 6. Verify Payment
```
GET /api/payment/verify/:paymentId
Authorization: Bearer <token>
Response: { "success": true, "payment": {...} }
```

#### 7. My Payments
```
GET /api/payments/my
Authorization: Bearer <token>
Response: { "success": true, "payments": [...] }
```

---

## Frontend Implementation Details

### Payment Method Selector
Location: `frontend/index.html:238-247`
```html
<select id="payment-method" required>
    <option value="online">Online Payment (Card/bKash/Nagad)</option>
    <option value="cash">Cash (Pay at Counter)</option>
</select>
<small>Online Payment: Pay securely with Credit/Debit Card, bKash, or Nagad via SSL Commerz</small>
```

### Payment Helper Functions
Location: `frontend/app.js:658-689`
```javascript
function getPaymentMethodIcon(paymentMethod, cardType) {
    const method = (cardType || paymentMethod || 'cash').toLowerCase();
    const icons = {
        'visa': '💳 Visa',
        'master': '💳 Mastercard',
        // ... more icons
    };
    return icons[method] || `💳 ${method}`;
}

function formatCardNumber(lastFour) {
    return lastFour ? `•••• ${lastFour}` : '';
}
```

### Payment Initiation Function
Location: `frontend/app.js:727-800`
```javascript
async function proceedToPayment(bookingReference) {
    // 1. Validate user authentication
    // 2. Call /api/payment/initiate endpoint
    // 3. Store payment info in localStorage
    // 4. Redirect to SSL Commerz gateway
    // 5. Enhanced error handling with specific messages
}
```

### Enhanced Booking Display
Location: `frontend/app.js:636-645`
```javascript
// Shows payment status with icons
<div class="detail-row">
    <span>💳 Payment:</span>
    <span class="booking-status">${getPaymentMethodIcon(booking.payment_status)}</span>
</div>

// Shows payment method for completed payments
${booking.payment_status === 'paid' && booking.payment_method ? `
    <div class="detail-row payment-method-info">
        <span>📄 Method:</span>
        <span>${getPaymentMethodIcon(booking.payment_method, booking.card_type)}</span>
    </div>
` : ''}
```

---

## Summary

BusOps now has a complete, secure card payment system with:

✅ **Multiple Payment Methods:** Cards, bKash, Nagad
✅ **SSL Commerz Integration:** PCI-compliant payment gateway
✅ **Enhanced UI:** Payment method icons and card display
✅ **Error Handling:** Specific, user-friendly error messages
✅ **Payment Tracking:** Complete payment history with details
✅ **Security:** PCI-compliant, JWT-protected endpoints
✅ **Testing:** Sandbox mode for development

The system is production-ready and can be deployed with real SSL Commerz credentials.

---

**Last Updated:** October 15, 2025
**Version:** 1.0
**Status:** Production Ready
