const axios = require('axios');

const BASE_URL = 'http://localhost:5000';
const OPERATOR_HEADER = { 'X-Operator-Subdomain': 'demo' };

// Test tokens (will be populated after login)
let passengerToken = '';
let adminToken = '';
let agentToken = '';

const results = {
  passed: [],
  failed: [],
  skipped: []
};

function log(emoji, message) {
  console.log(`${emoji} ${message}`);
}

function logResult(endpoint, status, message = '') {
  const emoji = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⏭️';
  log(emoji, `${endpoint.padEnd(50)} ${status} ${message}`);

  if (status === 'PASS') results.passed.push(endpoint);
  else if (status === 'FAIL') results.failed.push({ endpoint, message });
  else results.skipped.push({ endpoint, message });
}

async function test(method, endpoint, data = {}, headers = {}, expectedStatus = 200) {
  try {
    const config = {
      method,
      url: `${BASE_URL}${endpoint}`,
      headers: { 'Content-Type': 'application/json', ...headers },
      validateStatus: () => true // Don't throw on any status
    };

    if (method === 'POST' || method === 'PUT') {
      config.data = data;
    }

    const response = await axios(config);

    if (response.status === expectedStatus) {
      logResult(`${method} ${endpoint}`, 'PASS', `Status: ${response.status}`);
      return response.data;
    } else {
      logResult(`${method} ${endpoint}`, 'FAIL', `Expected ${expectedStatus}, got ${response.status}`);
      return null;
    }
  } catch (error) {
    logResult(`${method} ${endpoint}`, 'FAIL', error.message);
    return null;
  }
}

async function runTests() {
  console.log('\n🚀 BusOps SaaS - Comprehensive Endpoint Testing\n');
  console.log('='.repeat(80));

  // ==================== BASIC ENDPOINTS ====================
  console.log('\n📍 BASIC ENDPOINTS\n');
  await test('GET', '/');
  await test('GET', '/health');
  await test('GET', '/api/test-db');
  await test('GET', '/api/hello');

  // ==================== AUTHENTICATION ====================
  console.log('\n🔐 AUTHENTICATION ENDPOINTS\n');

  // Register passenger
  const passengerData = await test('POST', '/api/auth/register', {
    email: `testuser${Date.now()}@example.com`,
    password: 'Test123!',
    full_name: 'Test User',
    phone: '+8801712345678'
  });
  if (passengerData) passengerToken = passengerData.token;

  // Login admin
  const adminData = await test('POST', '/api/auth/login', {
    email: 'admin@busops.com',
    password: 'admin123'
  });
  if (adminData) adminToken = adminData.token;

  // Get current user
  await test('GET', '/api/auth/me', {}, { Authorization: `Bearer ${passengerToken}` });

  // ==================== ROUTES ====================
  console.log('\n🛣️  ROUTES ENDPOINTS\n');
  await test('GET', '/api/routes');
  await test('GET', '/api/routes/2', {}, OPERATOR_HEADER);
  await test('POST', '/api/routes', {
    origin: 'Dhaka',
    destination: 'Sylhet',
    distance_km: 244,
    duration_hours: 5.5,
    base_price: 750
  }, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('PUT', '/api/routes/2', {
    base_price: 800
  }, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  // Skip DELETE to not break test data
  logResult('DELETE /api/routes/:id', 'SKIP', 'Skipped to preserve data');

  // ==================== TRIPS ====================
  console.log('\n🚌 TRIPS ENDPOINTS\n');
  await test('GET', '/api/trips/search?origin=Dhaka&destination=Chittagong&date=2025-12-01');
  await test('GET', '/api/trips', {}, OPERATOR_HEADER);
  await test('GET', '/api/trips/2', {}, OPERATOR_HEADER);
  await test('GET', '/api/trips/2/seats', {}, OPERATOR_HEADER);

  // Create trip
  const tripData = await test('POST', '/api/trips', {
    route_id: 2,
    departure_time: '2025-12-01T10:00:00',
    arrival_time: '2025-12-01T16:00:00',
    bus_number: 'TEST-BUS-001',
    bus_type: 'AC',
    total_seats: 40,
    price: 750
  }, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });

  const newTripId = tripData?.trip?.id;
  if (newTripId) {
    await test('PUT', `/api/trips/${newTripId}`, {
      price: 800
    }, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  }

  // Skip DELETE to not break test data
  logResult('DELETE /api/trips/:id', 'SKIP', 'Skipped to preserve data');

  // ==================== BOOKINGS ====================
  console.log('\n📋 BOOKINGS ENDPOINTS\n');
  await test('GET', '/api/bookings', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('GET', '/api/bookings/my', {}, { Authorization: `Bearer ${passengerToken}` });

  // Create booking
  const bookingData = await test('POST', '/api/bookings', {
    trip_id: 2,
    seat_ids: [65], // A7 - available seat
    passenger_name: 'Test Passenger',
    passenger_phone: '+8801812345678',
    passenger_email: 'test@example.com',
    payment_method: 'cash'
  }, { ...OPERATOR_HEADER, Authorization: `Bearer ${passengerToken}` });

  const bookingRef = bookingData?.booking?.booking_reference;
  if (bookingRef) {
    await test('GET', `/api/bookings/${bookingRef}`, {}, { Authorization: `Bearer ${passengerToken}` });
    // Skip DELETE to not affect seat availability
    logResult(`DELETE /api/bookings/${bookingRef}`, 'SKIP', 'Skipped to preserve data');
  }

  // ==================== SEATS ====================
  console.log('\n💺 SEAT MANAGEMENT ENDPOINTS\n');
  await test('POST', '/api/seats/hold', {
    seat_ids: [69], // A8 - available
    minutes: 10
  }, { ...OPERATOR_HEADER, Authorization: `Bearer ${passengerToken}` });

  await test('POST', '/api/seats/release', {
    seat_ids: [69]
  }, { ...OPERATOR_HEADER, Authorization: `Bearer ${passengerToken}` });

  // ==================== AGENTS ====================
  console.log('\n👔 AGENT ENDPOINTS\n');

  // Register agent
  const agentData = await test('POST', '/api/agents/register', {
    full_name: `Test Agent ${Date.now()}`,
    email: `agent${Date.now()}@example.com`,
    password: 'Agent123!',
    phone: '+8801912345678'
  }, { ...OPERATOR_HEADER });

  const agentId = agentData?.agent?.id;

  // Approve agent
  if (agentId) {
    const approvalData = await test('PUT', `/api/admin/agents/${agentId}/approve`, {
      action: 'approve',
      commission_rate: 5.0
    }, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });

    // Login as agent
    if (approvalData && agentData.agent.email) {
      const agentLoginData = await test('POST', '/api/agents/login', {
        email: agentData.agent.email,
        password: 'Agent123!'
      });
      if (agentLoginData) agentToken = agentLoginData.token;
    }
  }

  if (agentToken) {
    await test('GET', '/api/agents/dashboard', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${agentToken}` });

    // Create agent booking
    await test('POST', '/api/agents/bookings', {
      trip_id: 2,
      seat_ids: [70], // B8 - available
      passenger_name: 'Agent Customer',
      passenger_phone: '+8801712345678',
      payment_method: 'cash'
    }, { ...OPERATOR_HEADER, Authorization: `Bearer ${agentToken}` });

    await test('GET', '/api/agents/bookings', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${agentToken}` });
  } else {
    logResult('GET /api/agents/dashboard', 'SKIP', 'No agent token');
    logResult('POST /api/agents/bookings', 'SKIP', 'No agent token');
    logResult('GET /api/agents/bookings', 'SKIP', 'No agent token');
  }

  await test('GET', '/api/admin/agents', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });

  // ==================== ADMIN ====================
  console.log('\n👨‍💼 ADMIN ENDPOINTS\n');
  await test('GET', '/api/admin/dashboard', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('GET', '/api/admin/bookings', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });

  if (bookingRef) {
    await test('PUT', `/api/admin/bookings/${bookingRef}`, {
      status: 'confirmed'
    }, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  }

  await test('GET', '/api/admin/users', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('GET', '/api/admin/revenue', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('GET', '/api/admin/trips', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('GET', '/api/admin/payments', {}, { ...OPERATOR_HEADER, Authorization: `Bearer ${adminToken}` });
  await test('GET', '/api/admin/operators', {}, { Authorization: `Bearer ${adminToken}` });

  // ==================== PAYMENTS ====================
  console.log('\n💳 PAYMENT ENDPOINTS\n');

  if (bookingRef) {
    const paymentData = await test('POST', '/api/payment/initiate', {
      booking_reference: bookingRef,
      payment_method: 'sslcommerz'
    }, { Authorization: `Bearer ${passengerToken}` });

    // Note: Cannot test callback URLs without actual SSL Commerz integration
    logResult('POST /api/payment/success', 'SKIP', 'Requires SSL Commerz callback');
    logResult('POST /api/payment/fail', 'SKIP', 'Requires SSL Commerz callback');
    logResult('POST /api/payment/cancel', 'SKIP', 'Requires SSL Commerz callback');
    logResult('POST /api/payment/ipn', 'SKIP', 'Requires SSL Commerz IPN');

    if (paymentData?.payment?.id) {
      await test('GET', `/api/payment/verify/${paymentData.payment.id}`, {}, { Authorization: `Bearer ${passengerToken}` });
    }
  }

  await test('GET', '/api/payments/my', {}, { Authorization: `Bearer ${passengerToken}` });

  // ==================== OPERATORS ====================
  console.log('\n🏢 OPERATOR ENDPOINTS\n');
  await test('GET', '/api/operators/by-subdomain/greenline');

  // Register operator
  await test('POST', '/api/operators/register', {
    company_name: `Test Operator ${Date.now()}`,
    contact_email: `operator${Date.now()}@example.com`,
    contact_phone: '+8801712345678',
    subdomain: `test${Date.now()}`,
    subscription_plan: 'starter'
  });

  await test('POST', '/api/operators/signup', {
    company_name: `Test Operator 2 ${Date.now()}`,
    contact_email: `operator2${Date.now()}@example.com`,
    contact_phone: '+8801712345679',
    admin_name: 'Test Admin',
    admin_password: 'Admin123!',
    subdomain: `test2${Date.now()}`
  });

  // ==================== DEMO ====================
  console.log('\n🎬 DEMO ENDPOINTS\n');
  await test('POST', '/api/demo/schedule', {
    name: 'Test User',
    email: 'demo@example.com',
    phone: '+8801712345678',
    company_name: 'Test Company',
    preferred_time: 'morning'
  });

  await test('GET', '/api/demo/requests', {}, { Authorization: `Bearer ${adminToken}` });

  // ==================== SUMMARY ====================
  console.log('\n' + '='.repeat(80));
  console.log('\n📊 TEST SUMMARY\n');
  console.log(`✅ Passed: ${results.passed.length}`);
  console.log(`❌ Failed: ${results.failed.length}`);
  console.log(`⏭️  Skipped: ${results.skipped.length}`);
  console.log(`📈 Total: ${results.passed.length + results.failed.length + results.skipped.length}`);

  if (results.failed.length > 0) {
    console.log('\n❌ FAILED TESTS:\n');
    results.failed.forEach(({ endpoint, message }) => {
      console.log(`  • ${endpoint}: ${message}`);
    });
  }

  console.log('\n' + '='.repeat(80));

  process.exit(results.failed.length > 0 ? 1 : 0);
}

runTests().catch(console.error);
