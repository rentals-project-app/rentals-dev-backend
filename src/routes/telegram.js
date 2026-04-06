const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth.middleware');
const { sendBookingNotification, sendPaymentNotification } = require('../config/telegram');

/**
 * Link user's Telegram account
 * POST /api/telegram/link
 */
router.post('/link', verifyToken, async (req, res) => {
  const { telegram_chat_id, telegram_username } = req.body;
  const user_id = req.user.id;

  if (!telegram_chat_id) {
    return res.status(400).json({ error: 'telegram_chat_id is required' });
  }

  try {
    await db.query(
      'UPDATE users SET telegram_chat_id = ?, telegram_username = ?, notify_via_telegram = true WHERE id = ?',
      [telegram_chat_id, telegram_username || '', user_id]
    );
    
    res.json({ 
      success: true, 
      message: 'Telegram account linked successfully!',
      data: { telegram_chat_id, telegram_username }
    });
  } catch (err) {
    console.error('Error linking Telegram:', err);
    res.status(500).json({ error: 'Failed to link Telegram account', details: err.message });
  }
});

/**
 * Unlink user's Telegram account
 * POST /api/telegram/unlink
 */
router.post('/unlink', verifyToken, async (req, res) => {
  const user_id = req.user.id;

  try {
    await db.query(
      'UPDATE users SET telegram_chat_id = NULL, telegram_username = NULL, notify_via_telegram = false WHERE id = ?',
      [user_id]
    );
    
    res.json({ 
      success: true, 
      message: 'Telegram account unlinked successfully!'
    });
  } catch (err) {
    console.error('Error unlinking Telegram:', err);
    res.status(500).json({ error: 'Failed to unlink Telegram account', details: err.message });
  }
});

/**
 * Get Telegram link status
 * GET /api/telegram/status
 */
router.get('/status', verifyToken, async (req, res) => {
  const user_id = req.user.id;

  try {
    const [rows] = await db.query(
      'SELECT telegram_chat_id, telegram_username, telegram_verified, notify_via_telegram FROM users WHERE id = ?',
      [user_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = rows[0];
    res.json({
      linked: !!user.telegram_chat_id,
      telegram_chat_id: user.telegram_chat_id,
      telegram_username: user.telegram_username,
      verified: user.telegram_verified,
      notifications_enabled: user.notify_via_telegram
    });
  } catch (err) {
    console.error('Error getting Telegram status:', err);
    res.status(500).json({ error: 'Failed to get Telegram status', details: err.message });
  }
});

/**
 * Toggle Telegram notifications
 * POST /api/telegram/toggle-notifications
 */
router.post('/toggle-notifications', verifyToken, async (req, res) => {
  const { enabled } = req.body;
  const user_id = req.user.id;

  try {
    await db.query(
      'UPDATE users SET notify_via_telegram = ? WHERE id = ?',
      [enabled ? 1 : 0, user_id]
    );
    
    res.json({ 
      success: true, 
      message: enabled ? 'Telegram notifications enabled' : 'Telegram notifications disabled',
      enabled
    });
  } catch (err) {
    console.error('Error toggling notifications:', err);
    res.status(500).json({ error: 'Failed to update notification settings', details: err.message });
  }
});

/**
 * Send test notification
 * POST /api/telegram/send-test
 */
router.post('/send-test', verifyToken, async (req, res) => {
  const user_id = req.user.id;

  try {
    const [rows] = await db.query(
      'SELECT telegram_chat_id FROM users WHERE id = ?',
      [user_id]
    );

    if (!rows.length || !rows[0].telegram_chat_id) {
      return res.status(400).json({ error: 'Telegram account not linked' });
    }

    const chatId = rows[0].telegram_chat_id;
    const testMessage = `
✅ **RentKH Test Notification**

If you see this message, your Telegram notifications are working correctly!

You'll now receive booking confirmations, payment receipts, and maintenance updates directly on Telegram.

Thank you for using RentKH! 🏠
    `;

    const { bot } = require('../config/telegram');
    if (bot) {
      await bot.sendMessage(chatId, testMessage.trim(), { parse_mode: 'Markdown' });
      res.json({ success: true, message: 'Test message sent!' });
    } else {
      res.status(500).json({ error: 'Telegram bot not configured' });
    }
  } catch (err) {
    console.error('Error sending test notification:', err);
    res.status(500).json({ error: 'Failed to send test notification', details: err.message });
  }
});

module.exports = router;
