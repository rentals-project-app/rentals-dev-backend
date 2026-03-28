const db = require("../config/db");
const { logError } = require("../config/services");

const getByBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    // Tenants can only view trackings for their own bookings
    if (isTenant) {
      const [[booking]] = await db.query("SELECT id FROM bookings WHERE id = ? AND user_id = ?", [bookingId, req.user.id]);
      if (!booking) return res.status(403).json({ message: "Access denied" });
    }

    const [list] = await db.query(
      "SELECT * FROM trackings WHERE booking_id = ? ORDER BY created_at ASC",
      [bookingId]
    );
    res.json({ list });
  } catch (err) { logError("tracking.getByBooking", err.message, res); }
};

const getRecent = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    let query = `
      SELECT t.*, b.guest_name, r.room_number 
      FROM trackings t
      JOIN bookings b ON t.booking_id = b.id
      JOIN rooms r ON b.room_id = r.id
    `;
    const params = [];

    if (isTenant) {
      query += " WHERE b.user_id = ?";
      params.push(req.user.id);
    }

    query += " ORDER BY t.created_at DESC LIMIT 10";

    const [list] = await db.query(query, params);
    res.json({ list });
  } catch (err) { logError("tracking.getRecent", err.message, res); }
};

const getPublicStatus = async (req, res) => {
  try {
    const { id, contact } = req.query; // id = booking_id, contact = email or phone
    if (!id || !contact) return res.status(400).json({ message: "Booking ID and contact info required" });

    const [[booking]] = await db.query(`
      SELECT b.id, b.status, b.guest_name, r.room_number, bu.name as building_name
      FROM bookings b
      JOIN rooms r ON b.room_id = r.id
      JOIN buildings bu ON r.building_id = bu.id
      WHERE b.id = ? AND (b.guest_email = ? OR b.guest_phone = ?)
    `, [id, contact, contact]);

    if (!booking) return res.status(404).json({ message: "No matching booking found" });

    const [history] = await db.query(
      "SELECT status, notes, created_at FROM trackings WHERE booking_id = ? ORDER BY created_at ASC",
      [id]
    );

    res.json({ booking, history });
  } catch (err) { logError("tracking.getPublicStatus", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { booking_id, status, notes } = req.body;
    if (!booking_id || !status) return res.status(400).json({ message: "Booking ID and status required" });

    const [result] = await db.query(
      "INSERT INTO trackings (booking_id, status, notes) VALUES (?, ?, ?)",
      [booking_id, status, notes]
    );
    res.json({ message: "Tracking record created", id: result.insertId });
  } catch (err) { logError("tracking.create", err.message, res); }
};

module.exports = { getByBooking, create, getRecent, getPublicStatus };
