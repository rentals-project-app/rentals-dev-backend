const db = require("../config/db");
const { logError, createNotification, notifyAction } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT t.*, 
             u.name as tenant_name, u.email as tenant_email, u.phone as tenant_phone,
             r.room_number, b.name as building_name
      FROM tenancies t
      JOIN users u ON t.tenant_id = u.id
      JOIN rooms r ON t.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ORDER BY t.id DESC
    `);
    res.json({ list });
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
    const [[tenancy]] = await connection.query("SELECT room_id FROM tenancies WHERE id = ?", [req.params.id]);
    if (tenancy) {
      // Set room back to available
      await connection.query("UPDATE rooms SET status = 'available' WHERE id = ?", [tenancy.room_id]);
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

module.exports = { getAll, create, update, remove };
