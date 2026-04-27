const db = require("../config/db");
const bcrypt = require("bcrypt");
const { logError, createNotification, notifyAction } = require("../config/services");

const selectQuery = `
  SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.manager_id, u.created_at,
  up.address, up.id_card, up.emergency_contact, up.gender, up.date_of_birth,
  (SELECT GROUP_CONCAT(role_id) FROM user_roles WHERE user_id = u.id) as roles
  FROM users u LEFT JOIN user_profiles up ON u.id = up.user_id
`;

const getAll = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let whereClause = "";
    let params = [];
    if (search) {
      whereClause = "WHERE u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?";
      params = [`%${search}%`, `%${search}%`, `%${search}%`];
    }

    const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM users u ${whereClause}`, params);
    const [list] = await db.query(`${selectQuery} ${whereClause} ORDER BY u.id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);

    res.json({ 
      list, 
      total, 
      page, 
      limit, 
      totalPages: Math.ceil(total / limit) 
    });
  } catch (err) { logError("user.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [list] = await db.query(`${selectQuery} WHERE u.id = ?`, [req.params.id]);
    res.json({ list });
  } catch (err) { logError("user.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { name, email, password, phone, manager_id, avatar_url, status = 'active' } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: "Name, email, and password required" });

    const [[exists]] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
    if (exists) return res.status(400).json({ message: "Email already exists" });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      "INSERT INTO users (name, email, password, phone, manager_id, avatar_url, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [name, email, hash, phone, manager_id, avatar_url, status]
    );
    const userId = result.insertId;

    // Assign Roles
    const { roles } = req.body;
    if (roles && Array.isArray(roles) && roles.length > 0) {
      const roleValues = roles.map(roleId => [userId, roleId]);
      await db.query("INSERT INTO user_roles (user_id, role_id) VALUES ?", [roleValues]);
    }

    await notifyAction(req, 'create', 'User', { id: userId, name, email, targetUserId: userId });

    res.json({ message: "User created successfully", id: userId });
  } catch (err) { logError("user.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { password } = req.body;
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    // Tenants can only update their own account
    if (isTenant && String(req.user.id) !== String(id)) {
      return res.status(403).json({ message: "Forbidden. You can only update your own account." });
    }

    const allowedFields = ['name', 'email', 'phone', 'manager_id', 'avatar_url', 'status'];

    // Tenants cannot change their own status or role
    if (isTenant) {
      const tenantAllowed = ['name', 'email', 'phone'];
      const fields = {};
      tenantAllowed.forEach(field => {
        if (req.body.hasOwnProperty(field)) {
          fields[field] = req.body[field];
        }
      });

      if (password) {
        fields.password = await bcrypt.hash(password, 10);
      }

      if (Object.keys(fields).length > 0) {
        const keys = Object.keys(fields).map(k => `${k} = ?`).join(', ');
        const values = [...Object.values(fields), id];
        await db.query(`UPDATE users SET ${keys} WHERE id = ?`, values);
      }

      return res.json({ message: "User updated successfully" });
    }

    // Admin/Manager full update
    const fields = {};
    allowedFields.forEach(field => {
      if (req.body.hasOwnProperty(field)) {
        fields[field] = req.body[field];
      }
    });

    if (password) {
      fields.password = await bcrypt.hash(password, 10);
    }

    if (Object.keys(fields).length > 0) {
      const keys = Object.keys(fields).map(k => `${k} = ?`).join(', ');
      const values = [...Object.values(fields), id];
      await db.query(`UPDATE users SET ${keys} WHERE id = ?`, values);
    }

    // Update Roles
    const { roles } = req.body;
    if (roles && Array.isArray(roles)) {
      await db.query("DELETE FROM user_roles WHERE user_id = ?", [id]);
      if (roles.length > 0) {
        const roleValues = roles.map(roleId => [id, roleId]);
        await db.query("INSERT INTO user_roles (user_id, role_id) VALUES ?", [roleValues]);
      }
    }

    await notifyAction(req, 'update', 'User', { id, name: req.body.name, targetUserId: id });

    res.json({ message: "User updated successfully" });
  } catch (err) { logError("user.update", err.message, res); }
};

const remove = async (req, res) => {
  try {
    const { id } = req.params;
    
    await db.query("UPDATE buildings SET manager_id = NULL WHERE manager_id = ?", [id]);
    await db.query("DELETE FROM notifications WHERE user_id = ?", [id]);
    
    const [[user]] = await db.query("SELECT avatar_url FROM users WHERE id = ?", [id]);
    if (user && user.avatar_url) {
      const fs = require("fs");
      const path = require("path");
      const filePath = path.join(process.env.IMAGE_PATH || "C:/xampp/htdocs/rental_images", user.avatar_url);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) { console.error("Error deleting avatar:", e); }
      }
    }

    await db.query("DELETE FROM user_roles WHERE user_id = ?", [id]);
    await db.query("DELETE FROM user_profiles WHERE user_id = ?", [id]);
    
    const [result] = await db.query("DELETE FROM users WHERE id = ?", [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "User not found" });

    await notifyAction(req, 'delete', 'User', { id });

    res.json({ message: "User deleted successfully" });
  } catch (err) { 
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({ 
        message: "Cannot delete user. This user has active records in other tables (e.g., tenancies or bookings). Please remove those records first." 
      });
    }
    logError("user.remove", err.message, res); 
  }
};

module.exports = { getAll, getById, create, update, remove };
