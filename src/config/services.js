const fs = require("fs/promises");
const moment = require("moment");
const jwt = require("jsonwebtoken");
const { Config } = require("./config");
const db = require("./db");

const logError = async (controller, message, res) => {
  // Append the log message to the file (create the file if it doesn't exist)
  try {
    const timestamp = moment().format("DD/MM/YY HH:mm:ss");
    const path = "./logs/" + controller + ".txt";
    const logMessage = "[" + timestamp + "]" + message + "\n\n";
    await fs.appendFile(path, logMessage);
  } catch (error) {
    console.error("Error writing to log file: ", error);
  }
  res.status(500).json({ 
    message: "Internal server error", 
    error: message,
    controller: controller 
  });
};


const isEmptyOrNull = (value) => {
  if (value === "" || value === null || value === undefined) {
    return true;
  }
  return false;
};



const createNotification = async (user_id, title, message, type = 'info', actor_id = null) => {
  try {
    await db.query(
      "INSERT INTO notifications (user_id, title, message, type, actor_id) VALUES (?, ?, ?, ?, ?)",
      [user_id, title, message, type, actor_id]
    );
  } catch (error) {
    console.error("Error creating notification:", error);
  }
};

const notifyAllUsers = async (title, message, type = 'info', actor_id = null) => {
  try {
    const [users] = await db.query("SELECT id FROM users WHERE status = 'active'");
    const notificationPromises = users.map(user => 
      createNotification(user.id, title, message, type, actor_id)
    );
    await Promise.all(notificationPromises);
  } catch (err) {
    console.error("notifyAllUsers error:", err);
  }
};

/**
 * Unified Notification Helper
 * @param {Object} req - Express request object (to get actor)
 * @param {'create'|'update'|'delete'|'status_change'} action 
 * @param {string} resource - e.g., 'User', 'Room', 'Building'
 * @param {Object} data - Context data (id, name, room_number, targetUserId, etc.)
 */
const notifyAction = async (req, action, resource, data) => {
  const actorId = req.user?.id || null;
  let actorName = req.user?.name;

  if (!actorName && actorId) {
    try {
      const [[user]] = await db.query("SELECT name FROM users WHERE id = ?", [actorId]);
      if (user) actorName = user.name;
    } catch (e) { console.error("Error fetching actor name:", e); }
  }

  if (!actorName) actorName = req.user?.email || (actorId ? `#${actorId}` : "System");
  const targetUserId = data.targetUserId || null;
  let title = "";
  let message = "";
  let type = "info";

  const resName = resource.toLowerCase();
  const identifier = data.name || data.room_number || `#${data.id || ""}`;

  const resIcons = {
    booking: '📅',
    payment: '💳',
    maintenance: '🔧',
    user: '👤',
    room: '🏠',
    building: '🏢',
    tenancy: '📜'
  };
  const icon = resIcons[resName] || '🔔';
  const actionLabel = action.charAt(0).toUpperCase() + action.slice(1).replace('_', ' ');

  switch (action) {
    case 'create':
      title = `✨ New ${resource}`;
      if (resName === 'booking') {
        const checkIn = moment(data.check_in_date).format('DD/MM/YY');
        const checkOut = moment(data.check_out_date).format('DD/MM/YY');
        const totalAmount = data.total_price > 0 ? data.total_price : (data.rent_price || 0);
        message = `🏠 *New Booking Request*\n` +
                  `────────────────────\n` +
                  `📍 *Property:* ${data.building_name || 'N/A'}\n` +
                  `🚪 *Room:* ${data.room_number || 'N/A'}\n` +
                  `👥 *Guest:* ${data.guest_name || data.name}\n` +
                  `📅 *Dates:* ${checkIn} → ${checkOut}\n` +
                  `💰 *Total Amount:* $${totalAmount}\n` +
                  `────────────────────\n` +
                  `👤 *Added by:* ${actorName}`;
      } else if (resName === 'payment') {
        message = `💳 *New Payment Received*\n` +
                  `────────────────────\n` +
                  `📍 *Property:* ${data.building_name || 'N/A'}\n` +
                  `🚪 *Room:* ${data.room_number || 'N/A'}\n` +
                  `👤 *Tenant:* ${data.tenant_name || data.name}\n` +
                  `💰 *Amount:* $${data.amount || 0}\n` +
                  `🏦 *Method:* ${data.method?.toUpperCase() || 'CASH'}\n` +
                  `────────────────────\n` +
                  `👤 *Verified by:* ${actorName}`;
      } else if (resName === 'maintenance') {
        message = `🔧 *Maintenance Request*\n` +
                  `────────────────────\n` +
                  `📍 *Property:* ${data.building_name || 'N/A'}\n` +
                  `🚪 *Room:* ${data.room_number || 'N/A'}\n` +
                  `📝 *Issue:* ${data.title || identifier}\n` +
                  `🚨 *Priority:* ${data.priority?.toUpperCase()}\n` +
                  `────────────────────\n` +
                  `👤 *Requested by:* ${actorName}`;
      } else {
        message = ` ✨ *${actorName}* created a new ${resName}: *${identifier}*`;
      }
      type = 'success';
      break;
    case 'update':
      title = `📝 ${resource} Updated`;
      message = `📝 *${actorName}* updated ${resName} *${identifier}*`;
      type = 'info';
      break;
    case 'delete':
      title = `🗑️ ${resource} Deleted`;
      message = `🗑️ *${actorName}* removed ${resName} *${identifier}*`;
      type = 'warning';
      break;
    case 'status_change':
      title = `🔔 ${resource} Status`;
      const statusTitle = data.status?.toUpperCase().replace('_', ' ');
      message = `${icon} *${resource} Update*\n` +
                `────────────────────\n` +
                `🚪 *Room:* ${data.room_number || identifier}\n` +
                `✅ *Status:* ${statusTitle}\n` +
                `👤 *Actor:* ${actorName}\n` +
                `────────────────────`;
      type = data.status === 'confirmed' || data.status === 'active' ? 'success' : 'info';
      break;
  }

  if (title && message) {
    // 1. Notify all users (Database)
    await notifyAllUsers(title, message, type, actorId);
    
    // 2. Notify Target User if exists
    if (targetUserId && action !== 'delete') {
      await createNotification(targetUserId, title, message, type, actorId);
      
      // ── Telegram to Target User ──
      try {
        const [[user]] = await db.query("SELECT telegram_chat_id, notify_via_telegram FROM users WHERE id = ?", [targetUserId]);
        if (user && user.telegram_chat_id && user.notify_via_telegram) {
          const { bot } = require("./telegram");
          if (bot) {
            bot.sendMessage(user.telegram_chat_id, `🔔 *${title}*\n\n${message}`, { parse_mode: 'Markdown' });
          }
        }
      } catch (e) { console.error("Telegram (target) error:", e); }
    }

    // ── Telegram to Admins (for crucial actions) ──
    if (resName === 'booking' || resName === 'payment' || resName === 'maintenance') {
      try {
        const [admins] = await db.query(
          `SELECT DISTINCT u.telegram_chat_id 
           FROM users u
           JOIN user_roles ur ON u.id = ur.user_id
           JOIN roles r ON ur.role_id = r.id
           WHERE (r.name LIKE '%Admin%' OR r.name LIKE '%Owner%' OR r.name LIKE '%Manager%' OR r.name LIKE '%Supervisor%') 
           AND u.telegram_chat_id IS NOT NULL 
           AND u.notify_via_telegram = 1`
        );
        if (admins.length > 0) {
          const { bot } = require("./telegram");
          if (bot) {
            const adminMsg = `🛡️ *SYSTEM ALERT*\n${message}\n🕒 _${moment().format("HH:mm:ss")}_`;
            admins.forEach(admin => {
              if (admin.telegram_chat_id) {
                bot.sendMessage(admin.telegram_chat_id, adminMsg, { parse_mode: 'Markdown' });
              }
            });
          }
        }
      } catch (e) { console.error("Telegram (admin) error:", e); }
    }
  }
};

module.exports = { 
  logError, 
  isEmptyOrNull, 
  createNotification,
  notifyAllUsers,
  notifyAction,
  logActivity,
};

/**
 * Log user activity to activity_logs table
 * @param {number|null} userId - The user who performed the action
 * @param {string} action - Description of the action (e.g., "User logged in")
 */
async function logActivity(userId, action) {
  try {
    await db.query("INSERT INTO activity_logs (user_id, action) VALUES (?, ?)", [userId, action]);
  } catch (err) {
    console.error("Error logging activity:", err);
  }
}
