const db = require("../config/db");
const { logError, notifyAction } = require("../config/services");
const crypto = require("crypto");

const generateBuildingQr = (id, name) => {
  const hash = crypto.createHash('md5').update(`BLD-${id}-${name}-${Date.now()}`).digest('hex').substring(0, 8).toUpperCase();
  return `BLD-${id}-${hash}`;
};

const getAll = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const search = req.query.search || "";
    const offset = (page - 1) * limit;

    let whereClause = "";
    let params = [];
    if (search) {
      whereClause = "WHERE name LIKE ? OR address LIKE ?";
      params = [`%${search}%`, `%${search}%`];
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM buildings ${whereClause}`, params);

    const [list] = await db.query(`
      SELECT b.*, u.name as manager_name, o.contact_name as owner_name, o.company_name as owner_company,
      (SELECT COUNT(*) FROM rooms WHERE building_id = b.id) as total_rooms
      FROM buildings b
      LEFT JOIN users u ON b.manager_id = u.id
      LEFT JOIN owners o ON b.owner_id = o.id
      ${whereClause}
      ORDER BY b.id DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);
    
    res.json({ 
      list, 
      total, 
      page, 
      limit, 
      totalPages: Math.ceil(total / limit) 
    });
  } catch (err) { logError("building.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [[item]] = await db.query("SELECT * FROM buildings WHERE id = ?", [req.params.id]);
    res.json({ item });
  } catch (err) { logError("building.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { name, address, location, map_url, manager_id, owner_id, status } = req.body;
    const image = req.file ? req.file.filename : null;

    if (!name) return res.status(400).json({ message: "Name is required" });

    // Initial insert with temporary QR
    const tempQr = `TEMP-BLD-${Date.now()}`;
    const [result] = await db.query(
      "INSERT INTO buildings (name, address, location, map_url, manager_id, owner_id, qr_code, status, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [name, address, location || null, map_url || null, manager_id || null, owner_id || null, tempQr, status || 'active', image]
    );
    
    const bldId = result.insertId;
    const qr_code = generateBuildingQr(bldId, name);
    
    // Update with real QR
    await db.query("UPDATE buildings SET qr_code = ? WHERE id = ?", [qr_code, bldId]);
    
    await notifyAction(req, 'create', 'Building', { id: bldId, name });

    res.json({ message: "Building created", id: bldId, qr_code });
  } catch (err) { logError("building.create", err.message, res); }
};


const update = async (req, res) => {
  try {
    const { name, address, location, map_url, manager_id, owner_id, qr_code, status } = req.body;
    const image = req.file ? req.file.filename : null;
    
    // Ensure qr_code exists, if not generate one (for legacy data)
    let finalQr = qr_code;
    if (!finalQr) {
      finalQr = generateBuildingQr(req.params.id, name);
    }

    if (image) {
      await db.query(
        "UPDATE buildings SET name=?, address=?, location=?, map_url=?, manager_id=?, owner_id=?, qr_code=?, status=?, image=? WHERE id=?",
        [name, address, location || null, map_url || null, manager_id || null, owner_id || null, finalQr, status, image, req.params.id]
      );
    } else {
      await db.query(
        "UPDATE buildings SET name=?, address=?, location=?, map_url=?, manager_id=?, owner_id=?, qr_code=?, status=? WHERE id=?",
        [name, address, location || null, map_url || null, manager_id || null, owner_id || null, finalQr, status, req.params.id]
      );
    }
    await notifyAction(req, 'update', 'Building', { id: req.params.id, name });

    res.json({ message: "Building updated", qr_code: finalQr });
  } catch (err) { logError("building.update", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM buildings WHERE id = ?", [req.params.id]);
    await notifyAction(req, 'delete', 'Building', { id: req.params.id });

    res.json({ message: "Building deleted" });
  } catch (err) { logError("building.remove", err.message, res); }
};

module.exports = { getAll, getById, create, update, remove };
