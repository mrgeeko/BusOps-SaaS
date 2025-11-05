// SMS Service for BusOps
// Supports multiple SMS gateways for Bangladesh market

const axios = require('axios');

class SMSService {
  constructor() {
    this.provider = process.env.SMS_PROVIDER || 'mock'; // mock, sslwireless, bulksmsbd, twilio
    this.enabled = process.env.SMS_ENABLED === 'true';
    this.apiKey = process.env.SMS_API_KEY;
    this.apiSecret = process.env.SMS_API_SECRET;
    this.senderId = process.env.SMS_SENDER_ID || 'BusOps';

    console.log(`[SMS] Service initialized: Provider=${this.provider}, Enabled=${this.enabled}`);
  }

  /**
   * Send SMS
   * @param {string} phone - Phone number in format +8801XXXXXXXXX
   * @param {string} message - SMS message text
   * @param {string} type - SMS type (transactional, promotional, otp)
   */
  async send(phone, message, type = 'transactional') {
    try {
      // Validate phone number
      if (!this.validatePhone(phone)) {
        throw new Error('Invalid phone number format. Use +8801XXXXXXXXX');
      }

      // Check if SMS is enabled
      if (!this.enabled) {
        console.log('[SMS] Service disabled. Would have sent:');
        console.log(`  To: ${phone}`);
        console.log(`  Message: ${message}`);
        return {
          success: true,
          message: 'SMS service disabled (development mode)',
          mock: true
        };
      }

      // Route to appropriate provider
      switch (this.provider) {
        case 'sslwireless':
          return await this.sendViaSSLWireless(phone, message, type);

        case 'bulksmsbd':
          return await this.sendViaBulkSMSBD(phone, message, type);

        case 'twilio':
          return await this.sendViaTwilio(phone, message, type);

        case 'mock':
        default:
          return await this.sendMock(phone, message, type);
      }
    } catch (error) {
      console.error('[SMS] Send failed:', error.message);
      return {
        success: false,
        message: error.message,
        error: true
      };
    }
  }

  /**
   * Send via SSL Wireless (Bangladesh)
   */
  async sendViaSSLWireless(phone, message, type) {
    const url = 'https://smsplus.sslwireless.com/api/v3/send-sms';

    try {
      const response = await axios.post(url, {
        api_token: this.apiKey,
        sid: this.senderId,
        msisdn: phone.replace('+', ''),
        sms: message,
        csms_id: Date.now().toString()
      });

      console.log('[SMS] SSL Wireless response:', response.data);

      return {
        success: response.data.status === 'SUCCESS',
        message: response.data.status_message,
        provider: 'sslwireless',
        messageId: response.data.smsid
      };
    } catch (error) {
      throw new Error(`SSL Wireless error: ${error.message}`);
    }
  }

  /**
   * Send via BulkSMSBD
   */
  async sendViaBulkSMSBD(phone, message, type) {
    const url = 'http://api.greenweb.com.bd/api.php';

    try {
      const response = await axios.get(url, {
        params: {
          token: this.apiKey,
          to: phone.replace('+88', ''),
          message: message
        }
      });

      console.log('[SMS] BulkSMSBD response:', response.data);

      return {
        success: true,
        message: 'SMS sent via BulkSMSBD',
        provider: 'bulksmsbd',
        messageId: response.data
      };
    } catch (error) {
      throw new Error(`BulkSMSBD error: ${error.message}`);
    }
  }

  /**
   * Send via Twilio (International)
   */
  async sendViaTwilio(phone, message, type) {
    const accountSid = this.apiKey;
    const authToken = this.apiSecret;
    const from = this.senderId;

    const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;

    try {
      const response = await axios.post(url,
        new URLSearchParams({
          From: from,
          To: phone,
          Body: message
        }), {
          auth: {
            username: accountSid,
            password: authToken
          }
        }
      );

      console.log('[SMS] Twilio response:', response.data);

      return {
        success: true,
        message: 'SMS sent via Twilio',
        provider: 'twilio',
        messageId: response.data.sid
      };
    } catch (error) {
      throw new Error(`Twilio error: ${error.message}`);
    }
  }

  /**
   * Mock SMS sending (for testing)
   */
  async sendMock(phone, message, type) {
    console.log('\n========================================');
    console.log('📱 MOCK SMS SENT');
    console.log('========================================');
    console.log(`To: ${phone}`);
    console.log(`Type: ${type}`);
    console.log(`Message:\n${message}`);
    console.log('========================================\n');

    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 100));

    return {
      success: true,
      message: 'Mock SMS sent (development mode)',
      provider: 'mock',
      messageId: `MOCK-${Date.now()}`,
      mock: true
    };
  }

  /**
   * Validate Bangladesh phone number
   * Format: +8801XXXXXXXXX (14 digits total)
   */
  validatePhone(phone) {
    const regex = /^\+880[1-9]\d{9}$/;
    return regex.test(phone);
  }

  /**
   * Format phone number to Bangladesh standard
   */
  formatPhone(phone) {
    // Remove all non-digit characters
    let cleaned = phone.replace(/\D/g, '');

    // Handle different input formats
    if (cleaned.startsWith('880')) {
      cleaned = cleaned;
    } else if (cleaned.startsWith('0')) {
      cleaned = '880' + cleaned.substring(1);
    } else if (cleaned.startsWith('1')) {
      cleaned = '880' + cleaned;
    }

    return '+' + cleaned;
  }

  /**
   * Send booking confirmation SMS
   */
  async sendBookingConfirmation(phone, bookingData) {
    const message = `BusOps Booking Confirmed!
Ref: ${bookingData.booking_reference}
Route: ${bookingData.origin} → ${bookingData.destination}
Date: ${new Date(bookingData.departure_time).toLocaleDateString('en-GB')}
Time: ${new Date(bookingData.departure_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
Seats: ${bookingData.num_seats}
Amount: ৳${bookingData.total_price}
Thank you for choosing BusOps!`;

    return await this.send(phone, message, 'transactional');
  }

  /**
   * Send payment reminder SMS
   */
  async sendPaymentReminder(phone, bookingRef, amount) {
    const message = `BusOps Payment Reminder
Booking Ref: ${bookingRef}
Amount Due: ৳${amount}
Please complete payment to confirm your booking.
Call: 01XXX-XXXXXX`;

    return await this.send(phone, message, 'transactional');
  }

  /**
   * Send trip departure reminder
   */
  async sendDepartureReminder(phone, bookingData, hoursBeforeDeparture) {
    const message = `BusOps Trip Reminder
Ref: ${bookingData.booking_reference}
Your bus departs in ${hoursBeforeDeparture} hour(s)
From: ${bookingData.origin}
Time: ${new Date(bookingData.departure_time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
Seat: ${bookingData.seat_number}
Have a safe journey!`;

    return await this.send(phone, message, 'transactional');
  }

  /**
   * Send OTP for verification
   */
  async sendOTP(phone, otp, expiryMinutes = 5) {
    const message = `Your BusOps verification code is: ${otp}
Valid for ${expiryMinutes} minutes.
Do not share this code with anyone.`;

    return await this.send(phone, message, 'otp');
  }

  /**
   * Send agent commission notification
   */
  async sendAgentCommission(phone, agentCode, commission, bookingRef) {
    const message = `BusOps Agent Commission
Agent: ${agentCode}
Booking: ${bookingRef}
Commission: ৳${commission}
Status: Pending Approval
Check your agent dashboard for details.`;

    return await this.send(phone, message, 'transactional');
  }

  /**
   * Send booking cancellation SMS
   */
  async sendCancellationConfirmation(phone, bookingRef, refundAmount) {
    const message = `BusOps Booking Cancelled
Ref: ${bookingRef}
Refund Amount: ৳${refundAmount}
Refund will be processed within 3-5 business days.
Thank you.`;

    return await this.send(phone, message, 'transactional');
  }

  /**
   * Send custom SMS
   */
  async sendCustom(phone, message) {
    return await this.send(phone, message, 'promotional');
  }
}

// Export singleton instance
module.exports = new SMSService();
