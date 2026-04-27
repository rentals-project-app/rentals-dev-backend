const db = require("../config/db");
const { logError, createNotification, notifyAction } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let whereClause = isTenant ? " WHERE t.tenant_id = ?" : "";
    let params = isTenant ? [req.user.id] : [];

    if (search) {
      const searchPattern = `%${search}%`;
      const searchClause = "(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR r.room_number LIKE ?)";
      whereClause += whereClause ? ` AND ${searchClause}` : ` WHERE ${searchClause}`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern);
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`
      SELECT COUNT(*) as total 
      FROM tenancies t 
      JOIN users u ON t.tenant_id = u.id
      JOIN rooms r ON t.room_id = r.id
      ${whereClause}
    `, params);

    // Get Paginated List
    let query = `
      SELECT t.*, 
             u.name as tenant_name, u.email as tenant_email, u.phone as tenant_phone,
             r.room_number, r.rent_price, b.name as building_name
      FROM tenancies t
      JOIN users u ON t.tenant_id = u.id
      JOIN rooms r ON t.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ${whereClause}
      ORDER BY t.id DESC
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
  } catch (err) { logError("tenancy.getAll", err.message, res); }
};

const create = async (req, res) => {
  const connection = await db.getConnection();
  await connection.beginTransaction();
  try {
    const { room_id, tenant_id, start_date, end_date, deposit } = req.body;
    if (!room_id || !tenant_id) return res.status(400).json({ message: "Room and tenant required" });

    // 1. Create tenancy
    const [result] = await connection.query(
      "INSERT INTO tenancies (room_id, tenant_id, start_date, end_date, deposit) VALUES (?, ?, ?, ?, ?)",
      [room_id, tenant_id, start_date, end_date, deposit]
    );

    // 2. Update room status to occupied
    await connection.query("UPDATE rooms SET status = 'occupied' WHERE id = ?", [room_id]);

    await connection.commit();
    await notifyAction(req, 'create', 'Tenancy', { id: result.insertId, tenant_id, targetUserId: tenant_id });

    res.json({ message: "Tenancy started", id: result.insertId });
  } catch (err) {
    await connection.rollback();
    logError("tenancy.create", err.message, res);
  } finally {
    connection.release();
  }
};

const update = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[tenancy]] = await db.query("SELECT tenant_id FROM tenancies WHERE id = ?", [req.params.id]);
      if (!tenancy || tenancy.tenant_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only update your own tenancies." });
      }
    }

    const { start_date, end_date, deposit, status } = req.body;
    await db.query(
      "UPDATE tenancies SET start_date=?, end_date=?, deposit=?, status=? WHERE id=?",
      [start_date, end_date, deposit, status, req.params.id]
    );
    res.json({ message: "Tenancy updated" });
  } catch (err) { logError("tenancy.update", err.message, res); }
};

const remove = async (req, res) => {
  const connection = await db.getConnection();
  await connection.beginTransaction();
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[tenancy]] = await connection.query("SELECT tenant_id FROM tenancies WHERE id = ?", [req.params.id]);
      if (!tenancy || tenancy.tenant_id !== req.user.id) {
        await connection.rollback();
        connection.release();
        return res.status(403).json({ message: "Forbidden. You can only delete your own tenancies." });
      }
    }

    const [[tenancyRoom]] = await connection.query("SELECT room_id FROM tenancies WHERE id = ?", [req.params.id]);
    if (tenancyRoom) {
      // Set room back to available
      await connection.query("UPDATE rooms SET status = 'available' WHERE id = ?", [tenancyRoom.room_id]);
    }
    await connection.query("DELETE FROM tenancies WHERE id = ?", [req.params.id]);
    await connection.commit();
    res.json({ message: "Tenancy ended and deleted" });
  } catch (err) {
    await connection.rollback();
    logError("tenancy.remove", err.message, res);
  } finally {
    connection.release();
  }
};

const checkout = async (req, res) => {
  const connection = await db.getConnection();
  await connection.beginTransaction();
  try {
    const [[tenancy]] = await connection.query("SELECT * FROM tenancies WHERE id = ?", [req.params.id]);
    if (!tenancy) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ message: "Tenancy not found" });
    }

    await connection.query("UPDATE tenancies SET status = 'ended' WHERE id = ?", [req.params.id]);
    await connection.query("UPDATE rooms SET status = 'available' WHERE id = ?", [tenancy.room_id]);

    await connection.commit();
    await notifyAction(req, 'checkout', 'Tenancy', { id: req.params.id, tenant_id: tenancy.tenant_id, targetUserId: tenancy.tenant_id });

    res.json({ message: "Tenant checked out successfully" });
  } catch (err) {
    await connection.rollback();
    logError("tenancy.checkout", err.message, res);
  } finally {
    connection.release();
  }
};

module.exports = { getAll, create, update, remove, checkout };
