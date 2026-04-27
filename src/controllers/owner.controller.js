const db = require("../config/db");
const { logError, notifyAction } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let whereClause = "";
    let params = [];
    if (search) {
      whereClause = "WHERE contact_name LIKE ? OR company_name LIKE ? OR email LIKE ?";
      params = [`%${search}%`, `%${search}%`, `%${search}%`];
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM owners ${whereClause}`, params);

    const [list] = await db.query(`SELECT * FROM owners ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]);
    
    res.json({ 
      list, 
      total, 
      page, 
      limit, 
      totalPages: Math.ceil(total / limit) 
    });
  } catch (err) { logError("owner.getAll", err.message, res); }
};

const getPublic = async (req, res) => {
  try {
    const [list] = await db.query("SELECT contact_name, company_name, phone, email, address, status FROM owners WHERE status = 'active' ORDER BY contact_name ASC");
    res.json({ list });
  } catch (err) { logError("owner.getPublic", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [[item]] = await db.query("SELECT * FROM owners WHERE id = ?", [req.params.id]);
    res.json({ item });
  } catch (err) { logError("owner.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { company_name, contact_name, phone, email, address, bank_name, bank_account_number, bank_account_name, status } = req.body;

    if (!contact_name) return res.status(400).json({ message: "Contact Name is required" });

    const bank_qr_code = req.file ? req.file.filename : null;

    const [result] = await db.query(
      "INSERT INTO owners (company_name, contact_name, phone, email, address, bank_name, bank_account_number, bank_account_name, bank_qr_code, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [company_name || null, contact_name, phone || null, email || null, address || null, bank_name || null, bank_account_number || null, bank_account_name || null, bank_qr_code, status || 'active']
    );
    
    await notifyAction(req, 'create', 'Property Owner', { id: result.insertId, contact_name });

    res.json({ message: "Owner created successfully", id: result.insertId });
  } catch (err) { logError("owner.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { company_name, contact_name, phone, email, address, bank_name, bank_account_number, bank_account_name, status } = req.body;
    
    if (!contact_name) return res.status(400).json({ message: "Contact Name is required" });

    let query = "UPDATE owners SET company_name=?, contact_name=?, phone=?, email=?, address=?, bank_name=?, bank_account_number=?, bank_account_name=?, status=? WHERE id=?";
    let params = [company_name || null, contact_name, phone || null, email || null, address || null, bank_name || null, bank_account_number || null, bank_account_name || null, status || 'active', req.params.id];

    if (req.file) {
      query = "UPDATE owners SET company_name=?, contact_name=?, phone=?, email=?, address=?, bank_name=?, bank_account_number=?, bank_account_name=?, status=?, bank_qr_code=? WHERE id=?";
      params = [company_name || null, contact_name, phone || null, email || null, address || null, bank_name || null, bank_account_number || null, bank_account_name || null, status || 'active', req.file.filename, req.params.id];
    }

    await db.query(query, params);

    await notifyAction(req, 'update', 'Property Owner', { id: req.params.id, contact_name });

    res.json({ message: "Owner updated successfully" });
  } catch (err) { logError("owner.update", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM owners WHERE id = ?", [req.params.id]);
    await notifyAction(req, 'delete', 'Property Owner', { id: req.params.id });

    res.json({ message: "Owner deleted" });
  } catch (err) { logError("owner.remove", err.message, res); }
};

module.exports = { getAll, getPublic, getById, create, update, remove };
