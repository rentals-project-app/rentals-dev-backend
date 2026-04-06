# Telegram Bot Configuration Guide

## 🤖 Setup Instructions

### 1. Create Telegram Bot

1. Open Telegram app
2. Search for **@BotFather**
3. Send `/newbot`
4. Follow prompts:
   - Bot name: "RentKH Bot"
   - Username: "rentkh_bot" (must be unique)
5. Copy the **API Token** (you'll need this!)

Example token: `123456789:ABCDefGhijKlmNoPqrsTuvWxYz`

### 2. Configure Backend

1. Add to `.env` file in rentals-api:
```
TELEGRAM_BOT_TOKEN=your_bot_token_here
```

2. Run migration to add Telegram columns to database:
```bash
cd rentals-api
node migrate_telegram.js
```

3. Install Telegram package (if not already installed):
```bash
npm install node-telegram-bot-api
```

4. Add Telegram routes to `src/app.js`:
```javascript
const telegramRoutes = require('./routes/telegram');
const telegramNotifyRoutes = require('./routes/telegram-notify');

// Add these routes
app.use('/api/telegram', telegramRoutes);
app.use('/api/telegram', telegramNotifyRoutes);
```

### 3. Update Frontend Settings

Add TelegramSettings component to your Settings page:

```jsx
// In Settings.jsx
import TelegramSettings from './TelegramSettings';

// Add to JSX:
<TelegramSettings />
```

### 4. Send Notifications from Booking

Update `src/controllers/booking.controller.js`:

```javascript
const api = require('express').Router();
const { sendBookingNotification } = require('../config/telegram');

// After creating booking:
async function createBooking(req, res) {
  try {
    // ... create booking code ...
    
    // Send Telegram notification if user linked
    try {
      const notifyRes = await fetch(`http://localhost:3000/api/telegram/notify-booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: req.user.id, booking_id: booking.id })
      });
    } catch (err) {
      console.log('Telegram notification failed (non-critical):', err.message);
    }
    
    res.json({ success: true, booking });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
```

## 🧪 Testing

1. **Start backend:**
   ```bash
   cd rentals-api
   npm start
   ```

2. **In the app:**
   - Go to Settings → Telegram Notifications
   - Message **@rentkh_bot** on Telegram
   - Send `/start` command
   - Copy your Chat ID
   - Paste it in app settings
   - Click "Link Telegram Account"
   - Click "Send Test Message"
   - Should receive test message on Telegram within seconds

3. **Test booking notification:**
   - Create a booking
   - Should receive notification on Telegram

## 📡 API Endpoints

### Link Telegram Account
**POST** `/api/telegram/link`
```json
{
  "telegram_chat_id": "123456789",
  "telegram_username": "@yourname"
}
```

### Get Status
**GET** `/api/telegram/status`

### Send Test
**POST** `/api/telegram/send-test`

### Toggle Notifications
**POST** `/api/telegram/toggle-notifications`
```json
{
  "enabled": true
}
```

### Notify Booking
**POST** `/api/telegram/notify-booking`
```json
{
  "user_id": 1,
  "booking_id": 5
}
```

### Notify Payment
**POST** `/api/telegram/notify-payment`
```json
{
  "user_id": 1,
  "payment_id": 10
}
```

## 🔐 Security Notes

- Keep your `TELEGRAM_BOT_TOKEN` secret
- Don't commit `.env` file to Git
- Only send notifications to verified Telegram users
- Validate all input before sending messages

## 🆘 Troubleshooting

| Issue | Solution |
|-------|----------|
| "Bot not connecting" | Check `TELEGRAM_BOT_TOKEN` is correct |
| "User not found" | Ensure user linked Telegram in settings |
| "No error but no message" | Check Telegram username is correct |
| "Timeout errors" | May be network issue, check internet |

## 📚 Resources

- [Telegram Bot API Docs](https://core.telegram.org/bots/api)
- [node-telegram-bot-api](https://github.com/yagop/node-telegram-bot-api)
