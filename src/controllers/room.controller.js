const crypto = require('crypto');
const db = require("../config/db");
const { logError, notifyAction } = require("../config/services");

const generateQrCode = (roomId, roomNumber) => {
  const hash = crypto.createHash('md5').update(`ROOM-${roomId}-${roomNumber}-${Date.now()}`).digest('hex').substring(0, 12).toUpperCase();
  return `RM-${roomId}-${hash}`;
};

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT r.*, b.name as building_name
      FROM rooms r
      LEFT JOIN buildings b ON r.building_id = b.id
      ORDER BY r.id DESC
    `);
    res.json({ list });
  } catch (err) { logError("room.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [[item]] = await db.query(`
      SELECT r.*, b.name as building_name, b.address as building_address
      FROM rooms r
      LEFT JOIN buildings b ON r.building_id = b.id
      WHERE r.id = ?
    `, [req.params.id]);
    
    if (item) {
        const [tenants] = await db.query(`
            SELECT t.*, u.name as user_name, u.email as user_email, u.phone as user_phone
            FROM tenancies t
            JOIN users u ON t.tenant_id = u.id
            WHERE t.room_id = ? AND t.status = 'active'
        `, [req.params.id]);
        item.current_tenants = tenants;
    }
    
    res.json({ item });
  } catch (err) { logError("room.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { building_id, room_number, status, rent_price, deposit, floor, type } = req.body;
    const image = req.file ? req.file.filename : null;
    
    if (!building_id || !room_number) return res.status(400).json({ message: "Building and room number required" });

    const autoQr = generateQrCode(0, room_number);

    const [result] = await db.query(
      "INSERT INTO rooms (building_id, room_number, status, rent_price, deposit, floor, type, image, qr_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [building_id, room_number, status || 'available', rent_price || 0, deposit || 0, floor || null, type || 'small', image, autoQr]
    );

    const qrCode = generateQrCode(result.insertId, room_number);
    await db.query("UPDATE rooms SET qr_code = ? WHERE id = ?", [qrCode, result.insertId]);

    await notifyAction(req, 'create', 'Room', { id: result.insertId, room_number, building_id });

    res.json({ message: "Room created", id: result.insertId, image, qr_code: qrCode });
  } catch (err) { logError("room.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { building_id, room_number, status, rent_price, deposit, floor, type } = req.body;
    const image = req.file ? req.file.filename : req.body.image;
    const qrCode = generateQrCode(req.params.id, room_number);
    
    await db.query(
      "UPDATE rooms SET building_id=?, room_number=?, status=?, rent_price=?, deposit=?, floor=?, type=?, image=?, qr_code=? WHERE id=?",
      [building_id, room_number, status, rent_price, deposit || 0, floor || null, type || 'small', image, qrCode, req.params.id]
    );
    await notifyAction(req, 'update', 'Room', { id: req.params.id, room_number });

    res.json({ message: "Room updated", image, qr_code: qrCode });
  } catch (err) { logError("room.update", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM rooms WHERE id = ?", [req.params.id]);
    await notifyAction(req, 'delete', 'Room', { id: req.params.id });

    res.json({ message: "Room deleted" });
  } catch (err) { logError("room.remove", err.message, res); }
};

module.exports = { getAll, getById, create, update, remove };
