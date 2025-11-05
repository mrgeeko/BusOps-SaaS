// Multi-Seat Booking Route Handler
// Handles booking of multiple seats in a single transaction
// Uses the database function: create_multi_seat_booking()

const express = require('express');
const router = express.Router();
const db = require('../db');

/**
 * POST /api/bookings/multi-seat
 * Create a booking with multiple seats atomically
 *
 * Request Body:
 * {
 *   "trip_id": 123,
 *   "seat_ids": [41, 42, 43],
 *   "passenger_names": ["John Doe", "Jane Doe", "Bob Smith"],  // Optional, one per seat
 *   "primary_passenger_name": "John Doe",
 *   "primary_passenger_phone": "+8801712345678",
 *   "primary_passenger_email": "john@example.com",  // Optional
 *   "payment_method": "cash" | "sslcommerz" | "bkash" | "nagad"
 * }
 *
 * Response:
 * {
 *   "success": true,
 *   "message": "Booking created successfully",
 *   "booking": {
 *     "id": 1,
 *     "booking_reference": "BK-ABC123",
 *     "trip_id": 123,
 *     "num_seats": 3,
 *     "total_price": 1500.00,
 *     "seats": [
 *       { "seat_id": 41, "seat_number": "A1", "passenger_name": "John Doe" },
 *       { "seat_id": 42, "seat_number": "A2", "passenger_name": "Jane Doe" },
 *       { "seat_id": 43, "seat_number": "A3", "passenger_name": "Bob Smith" }
 *     ]
 *   }
 * }
 */
router.post('/multi-seat', async (req, res) => {
  const client = await db.connect();

  try {
    const {
      trip_id,
      seat_ids,
      passenger_names,
      primary_passenger_name,
      primary_passenger_phone,
      primary_passenger_email,
      payment_method
    } = req.body;

    // Validation
    if (!trip_id || !seat_ids || !Array.isArray(seat_ids) || seat_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'trip_id and seat_ids (non-empty array) are required'
      });
    }

    if (!primary_passenger_name || !primary_passenger_phone) {
      return res.status(400).json({
        success: false,
        message: 'primary_passenger_name and primary_passenger_phone are required'
      });
    }

    if (!payment_method || !['cash', 'sslcommerz', 'bkash', 'nagad'].includes(payment_method)) {
      return res.status(400).json({
        success: false,
        message: 'Valid payment_method is required (cash, sslcommerz, bkash, nagad)'
      });
    }

    // Get operator_id from request context (set by tenant middleware)
    const operator_id = req.operatorId;

    if (!operator_id) {
      return res.status(400).json({
        success: false,
        message: 'Operator context required. Access via operator subdomain.'
      });
    }

    // Start transaction
    await client.query('BEGIN');

    // Verify trip exists and belongs to operator
    const tripResult = await client.query(`
      SELECT id, route_id, price, available_seats, operator_id
      FROM trips
      WHERE id = $1 AND operator_id = $2 AND status = 'scheduled'
      FOR UPDATE
    `, [trip_id, operator_id]);

    if (tripResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        message: 'Trip not found or not available for booking'
      });
    }

    const trip = tripResult.rows[0];

    // Check if enough seats available
    if (trip.available_seats < seat_ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Not enough seats available. Requested: ${seat_ids.length}, Available: ${trip.available_seats}`
      });
    }

    // Verify all seats exist, are available, and belong to this trip
    const seatsCheckResult = await client.query(`
      SELECT id, seat_number, is_available, trip_id
      FROM seats
      WHERE id = ANY($1::int[]) AND operator_id = $2
      FOR UPDATE
    `, [seat_ids, operator_id]);

    if (seatsCheckResult.rows.length !== seat_ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'One or more seats not found'
      });
    }

    // Check all seats belong to the same trip
    const wrongTripSeats = seatsCheckResult.rows.filter(s => s.trip_id !== trip_id);
    if (wrongTripSeats.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'All seats must belong to the same trip',
        wrong_seats: wrongTripSeats.map(s => s.seat_number)
      });
    }

    // Check all seats are available
    const unavailableSeats = seatsCheckResult.rows.filter(s => !s.is_available);
    if (unavailableSeats.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'One or more seats are already booked',
        unavailable_seats: unavailableSeats.map(s => s.seat_number)
      });
    }

    // Calculate total price
    const total_price = (parseFloat(trip.price) * seat_ids.length).toFixed(2);

    // Prepare passenger names array
    const passengerNamesArray = passenger_names && Array.isArray(passenger_names)
      ? passenger_names
      : Array(seat_ids.length).fill(primary_passenger_name);

    // Call database function to create multi-seat booking
    const bookingResult = await client.query(`
      SELECT * FROM create_multi_seat_booking(
        $1::INTEGER,  -- p_operator_id
        $2::INTEGER,  -- p_trip_id
        $3::INTEGER[], -- p_seat_ids
        $4::TEXT[],   -- p_passenger_names
        $5::VARCHAR,  -- p_primary_passenger_name
        $6::VARCHAR,  -- p_primary_passenger_phone
        $7::VARCHAR,  -- p_primary_passenger_email
        $8::DECIMAL,  -- p_total_price
        $9::VARCHAR   -- p_payment_method
      )
    `, [
      operator_id,
      trip_id,
      seat_ids,
      passengerNamesArray,
      primary_passenger_name,
      primary_passenger_phone,
      primary_passenger_email || null,
      total_price,
      payment_method
    ]);

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(500).json({
        success: false,
        message: 'Failed to create booking'
      });
    }

    const { booking_id, booking_reference } = bookingResult.rows[0];

    // Get full booking details with seats
    const bookingDetailsResult = await client.query(`
      SELECT
        b.id,
        b.booking_reference,
        b.trip_id,
        b.operator_id,
        b.passenger_name,
        b.passenger_phone,
        b.passenger_email,
        b.num_seats,
        b.total_price,
        b.payment_status,
        b.payment_method,
        b.booking_status,
        b.booked_at,
        t.bus_number,
        t.departure_time,
        r.origin,
        r.destination,
        json_agg(
          json_build_object(
            'seat_id', bs.seat_id,
            'seat_number', s.seat_number,
            'seat_type', s.seat_type,
            'passenger_name', bs.passenger_name,
            'seat_price', bs.seat_price
          ) ORDER BY s.seat_number
        ) as seats
      FROM bookings b
      JOIN trips t ON b.trip_id = t.id
      JOIN routes r ON t.route_id = r.id
      LEFT JOIN booking_seats bs ON b.id = bs.booking_id
      LEFT JOIN seats s ON bs.seat_id = s.id
      WHERE b.id = $1
      GROUP BY b.id, t.bus_number, t.departure_time, r.origin, r.destination
    `, [booking_id]);

    await client.query('COMMIT');

    const booking = bookingDetailsResult.rows[0];

    res.status(201).json({
      success: true,
      message: 'Multi-seat booking created successfully',
      booking: {
        id: booking.id,
        booking_reference: booking.booking_reference,
        trip_id: booking.trip_id,
        trip_details: {
          bus_number: booking.bus_number,
          departure_time: booking.departure_time,
          origin: booking.origin,
          destination: booking.destination
        },
        passenger: {
          name: booking.passenger_name,
          phone: booking.passenger_phone,
          email: booking.passenger_email
        },
        num_seats: booking.num_seats,
        total_price: parseFloat(booking.total_price),
        payment_status: booking.payment_status,
        payment_method: booking.payment_method,
        booking_status: booking.booking_status,
        booked_at: booking.booked_at,
        seats: booking.seats
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating multi-seat booking:', error);

    // Handle specific error types
    if (error.message && error.message.includes('All seats in a booking must be from the same trip')) {
      return res.status(400).json({
        success: false,
        message: 'All seats must be from the same trip'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to create multi-seat booking',
      error: error.message
    });
  } finally {
    client.release();
  }
});

/**
 * GET /api/bookings/:booking_id/seats
 * Get all seats for a specific booking
 */
router.get('/:booking_id/seats', async (req, res) => {
  try {
    const { booking_id } = req.params;

    // Verify booking exists and user has access
    const bookingCheck = await db.query(`
      SELECT id, operator_id
      FROM bookings
      WHERE id = $1
    `, [booking_id]);

    if (bookingCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }

    // If operator context exists, verify access
    if (req.operatorId && bookingCheck.rows[0].operator_id !== req.operatorId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this booking'
      });
    }

    // Get all seats for the booking
    const result = await db.query(`
      SELECT * FROM get_booking_seats($1)
    `, [booking_id]);

    res.json({
      success: true,
      booking_id: parseInt(booking_id),
      seats: result.rows
    });

  } catch (error) {
    console.error('Error fetching booking seats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch booking seats',
      error: error.message
    });
  }
});

module.exports = router;
