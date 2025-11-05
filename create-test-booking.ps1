# Create Test Booking for Payment Testing

$API_URL = "http://localhost:5000/api"

# Login
$loginBody = @{
    email = "paymenttest@busops.com"
    password = "password123"
} | ConvertTo-Json

$loginResponse = Invoke-RestMethod -Uri "$API_URL/auth/login" -Method Post -Body $loginBody -ContentType "application/json"
$token = $loginResponse.token

Write-Host "Logged in successfully!" -ForegroundColor Green
Write-Host "Token: $($token.Substring(0,20))..." -ForegroundColor Cyan

# Create booking
$bookingBody = @{
    trip_id = 3
    seat_ids = @(77, 78)
    passenger_name = "Payment Test User"
    passenger_phone = "01712345678"
    passenger_email = "paymenttest@busops.com"
    payment_method = "online"
} | ConvertTo-Json

$bookingResponse = Invoke-RestMethod -Uri "$API_URL/bookings" -Method Post -Body $bookingBody -ContentType "application/json" -Headers @{Authorization="Bearer $token"}

Write-Host "`nBooking created successfully!" -ForegroundColor Green
Write-Host "Booking Reference: $($bookingResponse.booking.booking_reference)" -ForegroundColor Yellow
Write-Host "Total Price: $($bookingResponse.booking.total_price) BDT" -ForegroundColor Cyan
Write-Host "Payment Status: $($bookingResponse.booking.payment_status)" -ForegroundColor Magenta

# Initiate payment
$paymentBody = @{
    booking_reference = $bookingResponse.booking.booking_reference
} | ConvertTo-Json

$paymentResponse = Invoke-RestMethod -Uri "$API_URL/payment/initiate" -Method Post -Body $paymentBody -ContentType "application/json" -Headers @{Authorization="Bearer $token"}

Write-Host "`nPayment initiated successfully!" -ForegroundColor Green
Write-Host "Payment ID: $($paymentResponse.payment_id)" -ForegroundColor Yellow
Write-Host "Gateway URL: $($paymentResponse.gateway_url.Substring(0,80))..." -ForegroundColor Cyan

Write-Host "`n========================================" -ForegroundColor White
Write-Host "PAYMENT TEST DATA" -ForegroundColor White
Write-Host "========================================" -ForegroundColor White
Write-Host "Email: paymenttest@busops.com" -ForegroundColor Yellow
Write-Host "Password: password123" -ForegroundColor Yellow
Write-Host "Booking Reference: $($bookingResponse.booking.booking_reference)" -ForegroundColor Yellow
Write-Host "Payment ID: $($paymentResponse.payment_id)" -ForegroundColor Yellow
Write-Host "`nNext Steps:" -ForegroundColor Green
Write-Host "1. Open index.html in your browser" -ForegroundColor White
Write-Host "2. Login with the email above" -ForegroundColor White
Write-Host "3. Go to 'My Bookings'" -ForegroundColor White
Write-Host "4. Find the booking and click 'Pay Now'" -ForegroundColor White
Write-Host "5. Complete payment on SSL Commerz" -ForegroundColor White
Write-Host "`nTest Card:" -ForegroundColor Green
Write-Host "Card Number: 4111 1111 1111 1111" -ForegroundColor Cyan
Write-Host "CVV: 123" -ForegroundColor Cyan
Write-Host "Expiry: 12/26" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor White
