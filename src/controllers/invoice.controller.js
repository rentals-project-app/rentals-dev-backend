const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT i.*, 
             u.name as tenant_name, r.room_number, b.name as building_name
      FROM invoices i
      JOIN users u ON i.tenant_id = u.id
      JOIN rooms r ON i.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ORDER BY i.year DESC, i.month DESC, i.id DESC
    `);
    res.json({ list });
  } catch (err) { logError("invoice.getAll", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { room_id, tenant_id, month, year, rent_amount, utility_amount, total_amount } = req.body;
    const [result] = await db.query(
      "INSERT INTO invoices (room_id, tenant_id, month, year, rent_amount, utility_amount, total_amount) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [room_id, tenant_id, month, year, rent_amount, utility_amount, total_amount]
    );
    res.json({ message: "Invoice created", id: result.insertId });
  } catch (err) { logError("invoice.create", err.message, res); }
};

const updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    await db.query("UPDATE invoices SET status = ? WHERE id = ?", [status, req.params.id]);
    res.json({ message: "Invoice status updated" });
  } catch (err) { logError("invoice.updateStatus", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM invoices WHERE id = ?", [req.params.id]);
    res.json({ message: "Invoice deleted" });
  } catch (err) { logError("invoice.remove", err.message, res); }
};

module.exports = { getAll, create, updateStatus, remove };
