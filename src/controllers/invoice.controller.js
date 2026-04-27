const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;
    const { room_id } = req.query;

    let whereClause = isTenant ? " WHERE i.tenant_id = ?" : " WHERE 1=1";
    let params = isTenant ? [req.user.id] : [];

    if (room_id) {
      whereClause += " AND i.room_id = ?";
      params.push(room_id);
    }

    if (search) {
      const searchPattern = `%${search}%`;
      whereClause += " AND (u.name LIKE ? OR r.room_number LIKE ? OR b.name LIKE ?)";
      params.push(searchPattern, searchPattern, searchPattern);
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`
      SELECT COUNT(*) as total 
      FROM invoices i 
      JOIN users u ON i.tenant_id = u.id
      JOIN rooms r ON i.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      ${whereClause}
    `, params);

    // Get Paginated List
    let query = `
      SELECT i.*, 
             u.name as tenant_name, r.room_number, r.rent_price as room_rent_price, b.name as building_name,
             p.id as payment_id, p.method as payment_method, p.payment_date,
             (SELECT image_url FROM payment_slips WHERE payment_id = p.id LIMIT 1) as slip_url,
             ut.water_previous, ut.water_current, ut.electricity_previous, ut.electricity_current,
             ut.water_total, ut.electricity_total,
             COALESCE(ut.total_amount, i.utility_amount) as utility_amount,
             i.rent_amount + COALESCE(ut.total_amount, i.utility_amount) as total_amount,
             o.company_name as owner_company, o.contact_name as owner_name, o.phone as owner_phone, o.email as owner_email, o.address as owner_address
      FROM invoices i
      JOIN users u ON i.tenant_id = u.id
      JOIN rooms r ON i.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      LEFT JOIN owners o ON b.owner_id = o.id
      LEFT JOIN (
        SELECT invoice_id, MAX(id) as latest_id
        FROM payments
        GROUP BY invoice_id
      ) p_max ON p_max.invoice_id = i.id
      LEFT JOIN payments p ON p.id = p_max.latest_id
      LEFT JOIN utilities ut ON ut.room_id = i.room_id AND ut.month = i.month AND ut.year = i.year
      ${whereClause}
      ORDER BY i.year DESC, i.month DESC, i.id DESC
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

const update = async (req, res) => {
  try {
    const { rent_amount, utility_amount, total_amount, status } = req.body;
    
    let query = "UPDATE invoices SET rent_amount = ?, utility_amount = ?, total_amount = ?";
    const params = [rent_amount, utility_amount, total_amount];

    if (status) {
      query += ", status = ?";
      params.push(status);
    }

    query += " WHERE id = ?";
    params.push(req.params.id);

    await db.query(query, params);
    res.json({ message: "Invoice updated" });
  } catch (err) { logError("invoice.update", err.message, res); }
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

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Delete payment slips associated with payments of this invoice
      await conn.query(`
        DELETE FROM payment_slips 
        WHERE payment_id IN (SELECT id FROM payments WHERE invoice_id = ?)
      `, [req.params.id]);

      // Delete payments associated with this invoice
      await conn.query("DELETE FROM payments WHERE invoice_id = ?", [req.params.id]);

      // Finally delete the invoice
      const [result] = await conn.query("DELETE FROM invoices WHERE id = ?", [req.params.id]);

      if (result.affectedRows === 0) {
        await conn.rollback();
        return res.status(404).json({ message: "Invoice not found" });
      }

      await conn.commit();
      res.json({ message: "Invoice and associated records deleted successfully" });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) { logError("invoice.remove", err.message, res); }
};

module.exports = { getAll, create, update, updateStatus, remove };
