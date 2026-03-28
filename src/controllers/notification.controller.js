const db = require("../config/db");

// Get all notifications for the authenticated user (role-aware)
const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRoles = req.user.roles || [];

    let rows;
    try {
      // Try role-aware query with target_role column
      [rows] = await db.query(`
        SELECT DISTINCT n.* FROM notifications n
        WHERE 
          n.user_id = ?
          OR (n.user_id IS NULL AND n.target_role IS NULL)
          OR (n.user_id IS NULL AND n.target_role IS NOT NULL AND n.target_role IN (?))
        ORDER BY n.created_at DESC
        LIMIT 100
      `, [userId, userRoles.length > 0 ? userRoles : ['__none__']]);
    } catch (e) {
      if (e.code === 'ER_BAD_FIELD_ERROR') {
        // target_role column doesn't exist yet - fallback to basic query
        [rows] = await db.query(
          "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
          [userId]
        );
      } else {
        throw e;
      }
    }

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

// Broadcast a notification to all users or to a specific role
const broadcastNotification = async (req, res) => {
  const { title, message, type, target_role } = req.body;

  if (!title || !message) {
    return res.status(400).json({ success: false, message: "title and message are required" });
  }

  try {
    if (target_role) {
      // Role-targeted broadcast
      try {
        await db.query(
          "INSERT INTO notifications (user_id, title, message, type, target_role) VALUES (NULL, ?, ?, ?, ?)",
          [title, message, type || 'info', target_role]
        );
      } catch (e) {
        if (e.code === 'ER_BAD_FIELD_ERROR') {
          // target_role column doesn't exist - just insert without it
          await db.query(
            "INSERT INTO notifications (user_id, title, message, type) VALUES (NULL, ?, ?, ?)",
            [title, message, type || 'info']
          );
        } else throw e;
      }

      // Insert directly for users who have this role
      const [users] = await db.query(`
        SELECT DISTINCT u.id FROM users u
        JOIN user_roles ur ON u.id = ur.user_id
        JOIN roles r ON ur.role_id = r.id
        WHERE r.name = ?
      `, [target_role]);

      if (users.length > 0) {
        const values = users.map(u => [u.id, title, message, type || 'info']);
        await db.query(
          "INSERT INTO notifications (user_id, title, message, type) VALUES ?",
          [values]
        );
      }

      res.status(201).json({ success: true, message: `Notification sent to ${target_role} role (${users.length} users)` });
    } else {
      // Broadcast to all users
      const [users] = await db.query("SELECT id FROM users WHERE status = 'active'");
      if (users.length === 0) {
        return res.status(404).json({ success: false, message: "No users found" });
      }

      const values = users.map(u => [u.id, title, message, type || 'info']);
      await db.query(
        "INSERT INTO notifications (user_id, title, message, type) VALUES ?",
        [values]
      );

      res.status(201).json({ success: true, message: `Notification sent to ${users.length} users` });
    }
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
      [id, req.user.id]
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
