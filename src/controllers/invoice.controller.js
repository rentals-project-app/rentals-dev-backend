const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    let query = `
      SELECT i.*, 
             u.name as tenant_name, r.room_number, b.name as building_name,
             p.id as payment_id, p.method as payment_method, p.payment_date,
             (SELECT image_url FROM payment_slips WHERE payment_id = p.id LIMIT 1) as slip_url
      FROM invoices i
      JOIN users u ON i.tenant_id = u.id
      JOIN rooms r ON i.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      LEFT JOIN payments p ON p.invoice_id = i.id
    `;
    const params = [];

    if (isTenant) {
      query += " WHERE i.tenant_id = ?";
      params.push(req.user.id);
    }

    query += " ORDER BY i.year DESC, i.month DESC, i.id DESC";

    const [list] = await db.query(query, params);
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
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[invoice]] = await db.query("SELECT tenant_id FROM invoices WHERE id = ?", [req.params.id]);
      if (!invoice || invoice.tenant_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only update your own invoices." });
      }
    }

    const { status } = req.body;
    await db.query("UPDATE invoices SET status = ? WHERE id = ?", [status, req.params.id]);
    res.json({ message: "Invoice status updated" });
  } catch (err) { logError("invoice.updateStatus", err.message, res); }
};

const remove = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[invoice]] = await db.query("SELECT tenant_id FROM invoices WHERE id = ?", [req.params.id]);
      if (!invoice || invoice.tenant_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only delete your own invoices." });
      }
    }

    await db.query("DELETE FROM invoices WHERE id = ?", [req.params.id]);
    res.json({ message: "Invoice deleted" });
  } catch (err) { logError("invoice.remove", err.message, res); }
};

module.exports = { getAll, create, updateStatus, remove };
