const db = require("../config/db");

// Get all notifications for the authenticated user
const getNotifications = async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
      [req.user.id]
    );
    res.json({ success: true, list: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Create a notification for a specific user
const createNotification = async (req, res) => {
  const { user_id, title, message, type } = req.body;
  
  if (!user_id || !title || !message) {
      return res.status(400).json({ success: false, message: "user_id, title, and message are required" });
  }

  try {
    const [result] = await db.query(
      "INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)",
      [user_id, title, message, type || 'info']
    );
    res.status(201).json({ success: true, notificationId: result.insertId });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Broadcast a notification to ALL users
const broadcastNotification = async (req, res) => {
  const { title, message, type } = req.body;

  if (!title || !message) {
    return res.status(400).json({ success: false, message: "title and message are required" });
  }

  try {
    // Get all user IDs
    const [users] = await db.query("SELECT id FROM users");
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: "No users found" });
    }

    // Build bulk insert values
    const values = users.map(u => [u.id, title, message, type || 'info']);
    await db.query(
      "INSERT INTO notifications (user_id, title, message, type) VALUES ?",
      [values]
    );

    res.status(201).json({ success: true, message: `Notification sent to ${users.length} users` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Mark a specific notification as read
const markAsRead = async (req, res) => {
  const { id } = req.params;
  try {
    const [result] = await db.query(
      "UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?",
      [id, req.user.id] // ensure users can only mark their own as read
    );
    if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: "Notification not found or unauthorized" });
    }
    res.json({ success: true, message: "Notification marked as read" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Mark all notifications as read for the current user
const markAllAsRead = async (req, res) => {
  try {
    await db.query(
      "UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND is_read = FALSE",
      [req.user.id]
    );
    res.json({ success: true, message: "All notifications marked as read" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Delete all notifications for the current user
const clearNotifications = async (req, res) => {
  try {
    await db.query("DELETE FROM notifications WHERE user_id = ?", [req.user.id]);
    res.json({ success: true, message: "All notifications cleared" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getNotifications,
  createNotification,
  broadcastNotification,
  markAsRead,
  markAllAsRead,
  clearNotifications
};
