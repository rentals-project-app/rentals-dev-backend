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
  res.status(500).send("Internal server error!");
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

  switch (action) {
    case 'create':
      title = `${resource} Created`;
      message = `${actorName} added a new ${resName}: ${identifier}`;
      type = 'success';
      break;
    case 'update':
      title = `${resource} Updated`;
      message = `${actorName} updated ${resName} ${identifier}`;
      type = 'info';
      break;
    case 'delete':
      title = `${resource} Deleted`;
      message = `${actorName} removed ${resName} ${identifier}`;
      type = 'warning';
      break;
    case 'status_change':
      title = `${resource} Status Updated`;
      message = `${resName} ${identifier} status changed to ${data.status}`;
      type = data.status === 'confirmed' || data.status === 'active' ? 'success' : 'info';
      break;
  }

  if (title && message) {
    // 1. Notify all users
    await notifyAllUsers(title, message, type, actorId);
    
    // 2. Notify Target User if exists and not already an admin (or just always for clarity)
    if (targetUserId && action !== 'delete') {
      await createNotification(targetUserId, title, message, type, actorId);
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
