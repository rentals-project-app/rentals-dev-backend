const db = require("../config/db");
const { logError } = require("../config/services");
const path = require("path");
const fs = require("fs");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let whereClause = isTenant ? " WHERE p.tenant_id = ?" : " WHERE 1=1";
    let params = isTenant ? [req.user.id] : [];

    if (search) {
      const searchPattern = `%${search}%`;
      whereClause += " AND (u.name LIKE ? OR r.room_number LIKE ? OR b.name LIKE ?)";
      params.push(searchPattern, searchPattern, searchPattern);
    }

    // Get Total Count and Stats
    const [[summary]] = await db.query(`
      SELECT 
        COUNT(*) as total,
        SUM(amount) as gross_revenue,
        SUM(CASE WHEN payment_date = CURDATE() THEN amount ELSE 0 END) as today_inflow,
        SUM(CASE WHEN payment_date = CURDATE() THEN 1 ELSE 0 END) as today_count
      FROM payments p 
      JOIN users u ON p.tenant_id = u.id
      JOIN rooms r ON p.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ${whereClause}
    `, params);

    // Get Paginated List
    let query = `
      SELECT p.*, 
             u.name as tenant_name, r.room_number, b.name as building_name,
             (SELECT image_url FROM payment_slips WHERE payment_id = p.id LIMIT 1) as slip_url
      FROM payments p
      JOIN users u ON p.tenant_id = u.id
      JOIN rooms r ON p.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ${whereClause}
      ORDER BY p.id DESC
      LIMIT ? OFFSET ?
    `;
    const [list] = await db.query(query, [...params, limit, offset]);

    res.json({ 
      list, 
      total: summary.total || 0, 
      gross_revenue: summary.gross_revenue || 0,
      today_inflow: summary.today_inflow || 0,
      today_count: summary.today_count || 0,
      page,  
      limit, 
      totalPages: Math.ceil((summary.total || 0) / limit) 
    });
  } catch (err) { logError("payment.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    let query = `
      SELECT p.*, 
             u.name as tenant_name, r.room_number, b.name as building_name
      FROM payments p
      JOIN users u ON p.tenant_id = u.id
      JOIN rooms r ON p.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      WHERE p.id = ?
    `;
    const params = [req.params.id];

    if (isTenant) {
      query += " AND p.tenant_id = ?";
      params.push(req.user.id);
    }

    const [[payment]] = await db.query(query, params);

    if (!payment) return res.status(404).json({ message: "Payment not found" });

    const [slips] = await db.query("SELECT * FROM payment_slips WHERE payment_id = ?", [payment.id]);
    payment.slips = slips;

    res.json({ payment });
  } catch (err) { logError("payment.getById", err.message, res); }
};

const create = async (req, res) => {
  const connection = await db.getConnection();
  await connection.beginTransaction();
  try {
    const { invoice_id, room_id, tenant_id, amount, payment_type, method, note, payment_date } = req.body;
    
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const finalTenantId = isTenant ? req.user.id : (tenant_id || req.user.id);

    if (!room_id || !finalTenantId || !amount) {
      return res.status(400).json({ message: "Room, tenant, and amount are required" });
    }

    const [result] = await connection.query(
      "INSERT INTO payments (invoice_id, room_id, tenant_id, amount, payment_type, method, note, payment_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid')",
      [invoice_id || null, room_id, finalTenantId, amount, payment_type || 'rent', method || 'cash', note || null, payment_date || new Date().toISOString().split('T')[0]]
    );
    const paymentId = result.insertId;

    if (invoice_id) {
      await connection.query("UPDATE invoices SET status = 'paid' WHERE id = ?", [invoice_id]);
    }

    if (req.file) {
      const imageUrl = req.file.filename;
      await connection.query(
        "INSERT INTO payment_slips (payment_id, image_url) VALUES (?, ?)",
        [paymentId, imageUrl]
      );
    }

    await connection.commit();

    // Get details for notification (outside transaction is fine)
    try {
      const [[details]] = await db.query(`
        SELECT p.*, u.name as tenant_name, r.room_number, b.name as building_name
        FROM payments p
        JOIN users u ON p.tenant_id = u.id
        JOIN rooms r ON p.room_id = r.id
        JOIN buildings b ON r.building_id = b.id
        WHERE p.id = ?
      `, [paymentId]);

      const { notifyAction } = require("../config/services");
      await notifyAction(req, 'create', 'Payment', { ...details, targetUserId: finalTenantId });
    } catch (e) { console.error("Payment notification error:", e); }

    res.json({ message: "Payment processed", id: paymentId });
  } catch (err) {
    await connection.rollback();
    logError("payment.create", err.message, res);
  } finally {
    connection.release();
  }
};

const uploadSlip = async (req, res) => {
  try {
    const { id } = req.params;
    if (!req.file) return res.status(400).json({ message: "No image uploaded" });

    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    let slipQuery = "SELECT id FROM payments WHERE id = ?";
    const slipParams = [id];

    if (isTenant) {
      slipQuery += " AND tenant_id = ?";
      slipParams.push(req.user.id);
    }

    const [[payment]] = await db.query(slipQuery, slipParams);
    if (!payment) return res.status(404).json({ message: "Payment not found" });

    await db.query(
      "INSERT INTO payment_slips (payment_id, image_url) VALUES (?, ?)",
      [id, req.file.filename]
    );

    res.json({ message: "Slip uploaded", image_url: req.file.filename });
  } catch (err) { logError("payment.uploadSlip", err.message, res); }
};

const getSlips = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[payment]] = await db.query("SELECT tenant_id FROM payments WHERE id = ?", [req.params.id]);
      if (!payment || payment.tenant_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only view slips for your own payments." });
      }
    }

    const [slips] = await db.query("SELECT * FROM payment_slips WHERE payment_id = ? ORDER BY created_at DESC", [req.params.id]);
    res.json({ slips });
  } catch (err) { logError("payment.getSlips", err.message, res); }
};

module.exports = { getAll, getById, create, uploadSlip, getSlips };
