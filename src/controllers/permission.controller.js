const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [list] = await db.query("SELECT id, name, group_name, web_route_key, is_menu_web FROM permissions ORDER BY group_name, name");

    // Group by group_name
    const grouped = {};
    list.forEach(p => {
      const group = p.group_name || 'General';
      if (!grouped[group]) grouped[group] = [];
      grouped[group].push(p);
    });

    res.json({ list, grouped });
  } catch (err) { logError("permission.getAll", err.message, res); }
};

const getByRole = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT p.id, p.name, p.group_name, p.web_route_key, p.is_menu_web
      FROM role_permissions rp
      JOIN permissions p ON rp.permission_id = p.id
      WHERE rp.role_id = ?
      ORDER BY p.group_name, p.name
    `, [req.params.roleId]);
    res.json({ list });
  } catch (err) { logError("permission.getByRole", err.message, res); }
};

const getByUser = async (req, res) => {
  try {
    const { getUserPermissions } = require("./auth.controller");
    const { permissions } = await getUserPermissions(req.params.userId);
    res.json({ list: permissions });
  } catch (err) { logError("permission.getByUser", err.message, res); }
};

const setRolePermissions = async (req, res) => {
  try {
    const { roleId } = req.params;
    const { permission_ids } = req.body;

    if (!Array.isArray(permission_ids)) {
      return res.status(400).json({ message: "permission_ids must be an array" });
    }

    // Remove all existing permissions for this role
    await db.query("DELETE FROM role_permissions WHERE role_id = ?", [roleId]);

    // Insert new permissions
    if (permission_ids.length > 0) {
      const values = permission_ids.map(pid => [roleId, pid]);
      await db.query("INSERT INTO role_permissions (role_id, permission_id) VALUES ?", [values]);
    }

    res.json({ message: "Role permissions updated" });
  } catch (err) { logError("permission.setRolePermissions", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { name, group_name, web_route_key, is_menu_web } = req.body;
    if (!name) return res.status(400).json({ message: "Permission name is required" });

    await db.query(
      "INSERT INTO permissions (name, group_name, web_route_key, is_menu_web) VALUES (?, ?, ?, ?)",
      [name, group_name || null, web_route_key || null, is_menu_web ? 1 : 0]
    );
    res.status(201).json({ message: "Permission created" });
  } catch (err) { logError("permission.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { name, group_name, web_route_key, is_menu_web } = req.body;
    await db.query(
      "UPDATE permissions SET name = ?, group_name = ?, web_route_key = ?, is_menu_web = ? WHERE id = ?",
      [name, group_name, web_route_key, is_menu_web ? 1 : 0, req.params.id]
    );
    res.json({ message: "Permission updated" });
  } catch (err) { logError("permission.update", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM permissions WHERE id = ?", [req.params.id]);
    res.json({ message: "Permission deleted" });
  } catch (err) { logError("permission.remove", err.message, res); }
};

module.exports = { getAll, getByRole, getByUser, setRolePermissions, create, update, remove };
