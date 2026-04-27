const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const offset = (page - 1) * limit;

    let whereClause = "";
    const params = [];

    if (isTenant) {
      whereClause = " WHERE al.user_id = ?";
      params.push(req.user.id);
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM activity_logs al ${whereClause}`, params);

    // Get Paginated List
    let query = `
      SELECT al.*, u.name as user_name, u.avatar_url
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const [list] = await db.query(query, [...params, limit, offset]);

    res.json({ 
      list, 
      total, 
      page, 
      limit, 
      totalPages: Math.ceil(total / limit) 
    });
  } catch (err) { logError("activity_logs.getAll", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { action } = req.body;
    if (!action) return res.status(400).json({ message: "Action is required" });

    const [result] = await db.query(
      "INSERT INTO activity_logs (user_id, action) VALUES (?, ?)",
      [req.user.id, action]
    );
    res.json({ message: "Activity logged", id: result.insertId });
  } catch (err) { logError("activity_logs.create", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM activity_logs WHERE id = ?", [req.params.id]);
    res.json({ message: "Activity log deleted" });
  } catch (err) { logError("activity_logs.remove", err.message, res); }
};

const clear = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    if (isTenant) {
      await db.query("DELETE FROM activity_logs WHERE user_id = ?", [req.user.id]);
    } else {
      await db.query("DELETE FROM activity_logs");
    }
    res.json({ message: "Activity logs cleared" });
  } catch (err) { logError("activity_logs.clear", err.message, res); }
};

module.exports = { getAll, create, remove, clear };
