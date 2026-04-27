require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.warn('⚠️  TELEGRAM_BOT_TOKEN not configured. Telegram notifications disabled.');
}

let bot = null;

try {
  if (token) {
    bot = new TelegramBot(token, { 
      polling: {
        interval: 300,
        autoStart: true,
        params: {
          timeout: 10
        }
      }
    });
    
    console.log('✓ Telegram Bot connected and listening');

    // Improved error handling for transient network issues
    const transientErrorCodes = ['ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENOTFOUND', 'ECONNREFUSED'];

    bot.on('polling_error', (error) => {
      if (error.code === 'ETELEGRAM' && error.message.includes('409')) {
        // Ignore - normal on first startup, old sessions closing
        return;
      }
      if (transientErrorCodes.includes(error.code)) {
        console.warn(`⚠️  Telegram Polling Warning (${error.code}): Connection transiently lost. Reconnecting...`);
        return;
      }
      console.error('Telegram Polling Error:', error.message || error);
    });

    // Handle generic errors silently or as warnings if transient
    bot.on('error', (error) => {
      if (transientErrorCodes.includes(error.code)) {
        console.warn(`⚠️  Telegram General Warning (${error.code}): ${error.message}`);
        return;
      }
      console.error('Telegram General Error:', error.message || error);
    });

    // Handle /start command
    bot.onText(/\/start/, (msg) => {
      try {
        const chatId = msg.chat.id;
        const firstName = msg.from.first_name || 'User';
        
        const text = `Welcome to RentKH Bot! 🏠\n\nHi ${firstName}! I'm your RentKH booking assistant.\n\nYour Telegram ID: \`${chatId}\`\n\nCopy this ID and paste it in your RentKH settings to receive booking notifications directly on Telegram.`;
        
        bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
      } catch (err) {
        console.error('Error in /start command:', err.message);
      }
    });

    // Handle /help command
    bot.onText(/\/help/, (msg) => {
      try {
        const chatId = msg.chat.id;
        const text = `📖 **RentKH Bot Help**\n\n/start - Start the bot\n/help - Show this help message\n/id - Get your Telegram ID\n\nYour Telegram ID: \`${chatId}\``;
        
        bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
      } catch (err) {
        console.error('Error in /help command:', err.message);
      }
    });

    // Handle /id command
    bot.onText(/\/id/, (msg) => {
      try {
        const chatId = msg.chat.id;
        const text = `Your Telegram ID: \`${chatId}\`\n\nUse this ID in RentKH settings to link your Telegram account.`;
        
        bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
      } catch (err) {
        console.error('Error in /id command:', err.message);
      }
    });

    // Handle any other message
    bot.on('message', (msg) => {
      try {
        const chatId = msg.chat.id;
        
        // Only respond to commands
        if (msg.text && !msg.text.startsWith('/')) {
          bot.sendMessage(chatId, `Thanks for your message! 👋\n\nUse /help to see available commands.`);
        }
      } catch (err) {
        console.error('Error handling message:', err.message);
      }
    });
  }
} catch (err) {
  console.error('Error initializing Telegram bot:', err.message);
}

// Export functions to send messages
const sendBookingNotification = async (chatId, bookingData) => {
  if (!bot) return false;
  
  try {
    const message = `
🏠 **New Booking Confirmation**

📍 **Room Details**
Building: ${bookingData.building_name}
Room: ${bookingData.room_number}
Type: ${bookingData.type}

📅 **Booking Dates**
Check-in: ${new Date(bookingData.check_in_date).toLocaleDateString()}
Check-out: ${new Date(bookingData.check_out_date).toLocaleDateString()}
Nights: ${bookingData.nights}

👥 **Guest Info**
Name: ${bookingData.guest_name}
Email: ${bookingData.guest_email}
Phone: ${bookingData.guest_phone}
Guests: ${bookingData.guest_count}

💰 **Payment**
Rent: $${bookingData.rent_amount}
Deposit: $${bookingData.deposit}
Total: $${bookingData.total_amount}

✅ Status: ${bookingData.status}

Thank you for booking with RentKH! We'll confirm your reservation soon.
    `;
    
    await bot.sendMessage(chatId, message.trim(), { parse_mode: 'Markdown' });
    return true;
  } catch (err) {
    console.error('Error sending booking notification:', err.message);
    return false;
  }
};

const sendPaymentNotification = async (chatId, paymentData) => {
  if (!bot) return false;
  
  try {
    const message = `
💳 **Payment Received**

Invoice: ${paymentData.invoice_id}
Amount: $${paymentData.amount}
Method: ${paymentData.method}
Date: ${new Date(paymentData.payment_date).toLocaleDateString()}

Status: ✅ Confirmed

Thank you for your payment!
    `;
    
    await bot.sendMessage(chatId, message.trim(), { parse_mode: 'Markdown' });
    return true;
  } catch (err) {
    console.error('Error sending payment notification:', err.message);
    return false;
  }
};

const sendMaintenanceNotification = async (chatId, maintenanceData) => {
  if (!bot) return false;
  
  try {
    const message = `
🔧 **Maintenance Notification**

Room: ${maintenanceData.room_number}
Issue: ${maintenanceData.issue}
Priority: ${maintenanceData.priority}
Status: ${maintenanceData.status}

We'll fix this as soon as possible!
    `;
    
    await bot.sendMessage(chatId, message.trim(), { parse_mode: 'Markdown' });
    return true;
  } catch (err) {
    console.error('Error sending maintenance notification:', err.message);
    return false;
  }
};

module.exports = {
  bot,
  sendBookingNotification,
  sendPaymentNotification,
  sendMaintenanceNotification
};
