const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [roles] = await db.query("SELECT id, name FROM roles ORDER BY name");

    // Get assigned users for each role
    for (const role of roles) {
      const [users] = await db.query(`
        SELECT u.id, u.name, u.email, u.avatar_url
        FROM user_roles ur
        JOIN users u ON ur.user_id = u.id
        WHERE ur.role_id = ?
      `, [role.id]);
      role.users = users;
    }

    res.json({ list: roles });
  } catch (err) { logError("role.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [[role]] = await db.query("SELECT id, name FROM roles WHERE id = ?", [req.params.id]);
    if (!role) return res.status(404).json({ message: "Role not found" });

    const [users] = await db.query(`
      SELECT u.id, u.name, u.email, u.avatar_url
      FROM user_roles ur
      JOIN users u ON ur.user_id = u.id
      WHERE ur.role_id = ?
    `, [role.id]);
    role.users = users;

    res.json({ role });
  } catch (err) { logError("role.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: "Role name is required" });

    await db.query("INSERT INTO roles (name) VALUES (?)", [name]);
    res.status(201).json({ message: "Role created" });
  } catch (err) { logError("role.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ message: "Role name is required" });

    await db.query("UPDATE roles SET name = ? WHERE id = ?", [name, req.params.id]);
    res.json({ message: "Role updated" });
  } catch (err) { logError("role.update", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM roles WHERE id = ?", [req.params.id]);
    res.json({ message: "Role deleted" });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({ message: "Cannot delete role. Users are assigned to it." });
    }
    logError("role.remove", err.message, res);
  }
};

const assignUser = async (req, res) => {
  try {
    const { user_id } = req.body;
    if (!user_id) return res.status(400).json({ message: "user_id is required" });

    await db.query("INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)", [user_id, req.params.id]);
    res.json({ message: "User assigned to role" });
  } catch (err) { logError("role.assignUser", err.message, res); }
};

const unassignUser = async (req, res) => {
  try {
    const { user_id } = req.body;
    if (!user_id) return res.status(400).json({ message: "user_id is required" });

    await db.query("DELETE FROM user_roles WHERE user_id = ? AND role_id = ?", [user_id, req.params.id]);
    res.json({ message: "User removed from role" });
  } catch (err) { logError("role.unassignUser", err.message, res); }
};

const getAvailableUsers = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT u.id, u.name, u.email, u.avatar_url
      FROM users u
      WHERE u.id NOT IN (SELECT user_id FROM user_roles WHERE role_id = ?)
      AND u.status = 'active'
      ORDER BY u.name
    `, [req.params.id]);
    res.json({ list });
  } catch (err) { logError("role.getAvailableUsers", err.message, res); }
};

module.exports = { getAll, getById, create, update, remove, assignUser, unassignUser, getAvailableUsers };
