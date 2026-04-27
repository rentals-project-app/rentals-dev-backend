const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let whereClause = isTenant ? " WHERE m.tenant_id = ?" : " WHERE 1=1";
    let params = isTenant ? [req.user.id] : [];

    if (search) {
      const searchPattern = `%${search}%`;
      whereClause += " AND (m.title LIKE ? OR m.description LIKE ? OR u.name LIKE ? OR r.room_number LIKE ? OR b.name LIKE ?)";
      params.push(searchPattern, searchPattern, searchPattern, searchPattern, searchPattern);
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`
      SELECT COUNT(*) as total 
      FROM maintenance_requests m 
      JOIN users u ON m.tenant_id = u.id
      JOIN rooms r ON m.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ${whereClause}
    `, params);

    // Get Paginated List
    let query = `
      SELECT m.*, m.description as issue_description,
             r.room_number, b.name as building_name,
             u.name as tenant_name
      FROM maintenance_requests m
      JOIN rooms r ON m.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      JOIN users u ON m.tenant_id = u.id
      ${whereClause}
      ORDER BY m.id DESC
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
  } catch (err) { logError("maintenance.getAll", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { room_id, tenant_id, description, priority = 'low', title = 'Maintenance Request' } = req.body;
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const finalTenantId = isTenant ? req.user.id : (tenant_id || req.user.id);
    
    const [result] = await db.query(
      "INSERT INTO maintenance_requests (room_id, tenant_id, title, description, priority, status) VALUES (?, ?, ?, ?, ?, 'pending')",
      [room_id, finalTenantId, title, description, priority]
    );

    // Get details for rich notification
    try {
      const [[details]] = await db.query(`
        SELECT m.*, r.room_number, bu.name as building_name, u.name as tenant_name
        FROM maintenance_requests m
        JOIN rooms r ON m.room_id = r.id
        JOIN buildings bu ON r.building_id = bu.id
        JOIN users u ON m.tenant_id = u.id
        WHERE m.id = ?
      `, [result.insertId]);

      const { notifyAction } = require("../config/services");
      await notifyAction(req, 'create', 'Maintenance', { ...details, targetUserId: finalTenantId });
    } catch (e) { console.error("Maintenance notification error:", e); }

    res.json({ message: "Maintenance request created", id: result.insertId });
  } catch (err) { logError("maintenance.create", err.message, res); }
};

const updateStatus = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[request]] = await db.query("SELECT tenant_id FROM maintenance_requests WHERE id = ?", [req.params.id]);
      if (!request || request.tenant_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only update your own maintenance requests." });
      }
    }

    const { status } = req.body;
    // status from frontend might be "In Progress" or "Resolved"
    let dbStatus = status.toLowerCase().replace(' ', '_');
    if (dbStatus === 'resolved') dbStatus = 'completed'; // align with DB enum
    
    await db.query("UPDATE maintenance_requests SET status = ? WHERE id = ?", [dbStatus, req.params.id]);
    res.json({ message: "Maintenance status updated" });
  } catch (err) { logError("maintenance.updateStatus", err.message, res); }
};

const remove = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[request]] = await db.query("SELECT tenant_id FROM maintenance_requests WHERE id = ?", [req.params.id]);
      if (!request || request.tenant_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only delete your own maintenance requests." });
      }
    }

    await db.query("DELETE FROM maintenance_requests WHERE id = ?", [req.params.id]);
    res.json({ message: "Maintenance request deleted" });
  } catch (err) { logError("maintenance.remove", err.message, res); }
};

module.exports = { getAll, create, updateStatus, remove };
