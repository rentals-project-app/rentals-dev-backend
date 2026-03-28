const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT p.*, 
             u.name as tenant_name, r.room_number, b.name as building_name
      FROM payments p
      JOIN users u ON p.tenant_id = u.id
      JOIN rooms r ON p.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ORDER BY p.id DESC
    `);
    res.json({ list });
  } catch (err) { logError("payment.getAll", err.message, res); }
};

const create = async (req, res) => {
  const connection = await db.getConnection();
  await connection.beginTransaction();
  try {
    const { invoice_id, room_id, tenant_id, amount, payment_type, method, note, payment_date } = req.body;
    
    // 1. Create payment
    const [result] = await connection.query(
      "INSERT INTO payments (invoice_id, room_id, tenant_id, amount, payment_type, method, note, payment_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid')",
      [invoice_id, room_id, tenant_id, amount, payment_type, method, note, payment_date]
    );

    // 2. If it's an invoice payment, update invoice status
    if (invoice_id) {
      await connection.query("UPDATE invoices SET status = 'paid' WHERE id = ?", [invoice_id]);
    }

    await connection.commit();
    res.json({ message: "Payment processed", id: result.insertId });
  } catch (err) {
    await connection.rollback();
    logError("payment.create", err.message, res);
  } finally {
    connection.release();
  }
};

module.exports = { getAll, create };
