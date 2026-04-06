const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { sendBookingNotification } = require('../config/telegram');

/**
 * Send booking notification to user's Telegram
 * POST /api/telegram/notify-booking
 */
router.post('/notify-booking', async (req, res) => {
  const { user_id, booking_id } = req.body;

  if (!user_id || !booking_id) {
    return res.status(400).json({ error: 'user_id and booking_id are required' });
  }

  try {
    // Get user's Telegram info
    const [userRows] = await db.query(
      'SELECT telegram_chat_id, notify_via_telegram FROM users WHERE id = ?',
      [user_id]
    );

    if (!userRows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userRows[0];

    if (!user.telegram_chat_id || !user.notify_via_telegram) {
      return res.status(400).json({ error: 'User has not linked Telegram or notifications are disabled' });
    }

    // Get booking details with room info
    const [bookingRows] = await db.query(`
      SELECT b.*, r.room_number, r.type, r.rent_price, r.deposit, 
             bld.name as building_name
      FROM bookings b
      JOIN rooms r ON b.room_id = r.id
      JOIN buildings bld ON r.building_id = bld.id
      WHERE b.id = ?
    `, [booking_id]);

    if (!bookingRows.length) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = bookingRows[0];
    
    // Calculate nights
    const checkIn = new Date(booking.check_in_date);
    const checkOut = new Date(booking.check_out_date);
    const nights = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));

    // Send notification
    const bookingData = {
      building_name: booking.building_name,
      room_number: booking.room_number,
      type: booking.type,
      check_in_date: booking.check_in_date,
      check_out_date: booking.check_out_date,
      nights,
      guest_name: booking.guest_name,
      guest_email: booking.guest_email,
      guest_phone: booking.guest_phone,
      guest_count: booking.guests,
      rent_amount: booking.total_price || (nights * booking.rent_price),
      deposit: booking.deposit,
      total_amount: (nights * booking.rent_price) + booking.deposit,
      status: booking.status
    };

    const sent = await sendBookingNotification(user.telegram_chat_id, bookingData);

    if (sent) {
      res.json({ success: true, message: 'Booking notification sent via Telegram' });
    } else {
      res.status(500).json({ error: 'Failed to send Telegram notification' });
    }
  } catch (err) {
    console.error('Error sending booking notification:', err);
    res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

/**
 * Send payment notification to user's Telegram
 * POST /api/telegram/notify-payment
 */
router.post('/notify-payment', async (req, res) => {
  const { user_id, payment_id } = req.body;

  if (!user_id || !payment_id) {
    return res.status(400).json({ error: 'user_id and payment_id are required' });
  }

  try {
    // Get user's Telegram info
    const [userRows] = await db.query(
      'SELECT telegram_chat_id, notify_via_telegram FROM users WHERE id = ?',
      [user_id]
    );

    if (!userRows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userRows[0];

    if (!user.telegram_chat_id || !user.notify_via_telegram) {
      return res.status(400).json({ error: 'User has not linked Telegram' });
    }

    // Get payment details
    const [paymentRows] = await db.query(`
      SELECT p.*, i.id as invoice_id, r.room_number
      FROM payments p
      LEFT JOIN invoices i ON p.invoice_id = i.id
      LEFT JOIN rooms r ON p.room_id = r.id
      WHERE p.id = ?
    `, [payment_id]);

    if (!paymentRows.length) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const payment = paymentRows[0];
    const { sendPaymentNotification } = require('../config/telegram');

    const paymentData = {
      invoice_id: payment.invoice_id || 'N/A',
      amount: payment.amount,
      method: payment.method,
      payment_date: payment.payment_date
    };

    const sent = await sendPaymentNotification(user.telegram_chat_id, paymentData);

    if (sent) {
      res.json({ success: true, message: 'Payment notification sent via Telegram' });
    } else {
      res.status(500).json({ error: 'Failed to send Telegram notification' });
    }
  } catch (err) {
    console.error('Error sending payment notification:', err);
    res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

module.exports = router;
