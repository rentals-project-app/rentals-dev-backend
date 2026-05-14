const db = require("../config/db");
const bcrypt = require("bcrypt");
const Joi = require("joi");
const { logError, createNotification, notifyAction } = require("../config/services");

// Validation Schemas
const userSchema = Joi.object({
  name: Joi.string().min(2).max(50).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).allow(null, ""),
  phone: Joi.string().max(20).allow(null, ""),
  manager_id: Joi.number().integer().allow(null),
  avatar_url: Joi.string().allow(null, ""),
  status: Joi.string().valid('active', 'inactive', 'suspended').default('active'),
  roles: Joi.array().items(Joi.number().integer()).allow(null)
});

const selectQuery = `
  SELECT u.id, u.name, u.email, u.phone, u.avatar_url, u.status, u.manager_id, u.created_at,
  up.address, up.id_card, up.emergency_contact, up.gender, up.date_of_birth,
  (SELECT GROUP_CONCAT(role_id) FROM user_roles WHERE user_id = u.id) as roles
  FROM users u LEFT JOIN user_profiles up ON u.id = up.user_id
`;

const getAll = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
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
  } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
  try {
    const [list] = await db.query(`${selectQuery} WHERE u.id = ?`, [req.params.id]);
    res.json({ list });
  } catch (err) { next(err); }
};

const create = async (req, res, next) => {
  try {
    const { error, value } = userSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const [[exists]] = await db.query("SELECT id FROM users WHERE email = ?", [value.email]);
    if (exists) return res.status(400).json({ message: "Email already exists" });

    const hash = await bcrypt.hash(value.password || 'Rental@123', 10);
    const [result] = await db.query(
      "INSERT INTO users (name, email, password, phone, manager_id, avatar_url, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [value.name, value.email, hash, value.phone, value.manager_id, value.avatar_url, value.status]
    );
    const userId = result.insertId;

    // Assign Roles
    if (value.roles && value.roles.length > 0) {
      const roleValues = value.roles.map(roleId => [userId, roleId]);
      await db.query("INSERT INTO user_roles (user_id, role_id) VALUES ?", [roleValues]);
    }

    await notifyAction(req, 'create', 'User', { id: userId, name: value.name, email: value.email, targetUserId: userId });

    res.json({ message: "User created successfully", id: userId });
  } catch (err) { next(err); }
};

const update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
    
    // Tenants can only update their own account
    if (!isAdmin && String(req.user.id) !== String(id)) {
      return res.status(403).json({ message: "Forbidden. You can only update your own account." });
    }

    const { error, value } = userSchema.validate(req.body, { allowUnknown: true });
    if (error) return res.status(400).json({ message: error.details[0].message });

    const fields = {};
    const allowedFields = isAdmin ? ['name', 'email', 'phone', 'manager_id', 'avatar_url', 'status'] : ['name', 'email', 'phone'];
    
    allowedFields.forEach(field => {
      if (value.hasOwnProperty(field)) {
        fields[field] = value[field];
      }
    });

    if (value.password) {
      fields.password = await bcrypt.hash(value.password, 10);
    }

    if (Object.keys(fields).length > 0) {
      const keys = Object.keys(fields).map(k => `${k} = ?`).join(', ');
      const values = [...Object.values(fields), id];
      await db.query(`UPDATE users SET ${keys} WHERE id = ?`, values);
    }

    // Roles update (Admin only)
    if (isAdmin && value.roles) {
      await db.query("DELETE FROM user_roles WHERE user_id = ?", [id]);
      if (value.roles.length > 0) {
        const roleValues = value.roles.map(roleId => [id, roleId]);
        await db.query("INSERT INTO user_roles (user_id, role_id) VALUES ?", [roleValues]);
      }
    }

    await notifyAction(req, 'update', 'User', { id, name: value.name, targetUserId: id });

    res.json({ message: "User updated successfully" });
  } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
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
  } catch (err) { next(err); }
};

module.exports = { getAll, getById, create, update, remove };
