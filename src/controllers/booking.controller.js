const db = require("../config/db");
const { logError, createNotification, notifyAction } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT b.*, r.room_number as room, u.name as user_name
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN users u ON b.user_id = u.id
      ORDER BY b.id DESC
    `);
    res.json({ list });
  } catch (err) { logError("booking.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [[item]] = await db.query(`
      SELECT b.*, r.room_number, r.image, bu.name as building_name, bu.address as building_address
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN buildings bu ON r.building_id = bu.id
      WHERE b.id = ?
    `, [req.params.id]);
    res.json({ item });
  } catch (err) { logError("booking.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { 
        room_id, 
        user_id, 
        guest_name, 
        guest_email, 
        guest_phone, 
        check_in_date, 
        check_out_date, 
        total_price,
        guests
    } = req.body;

    if (!room_id || (!user_id && !guest_name)) {
        return res.status(400).json({ message: "Room and guest info required" });
    }

    const [result] = await db.query(
      `INSERT INTO bookings 
      (room_id, user_id, guest_name, guest_email, guest_phone, check_in_date, check_out_date, total_price, guests, status) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [room_id, user_id || null, guest_name || null, guest_email || null, guest_phone || null, check_in_date, check_out_date, total_price || 0, guests || 1]
    );

    // Initial Tracking Log
    await db.query(
      "INSERT INTO trackings (booking_id, status, notes) VALUES (?, 'Booking Received', 'Your booking request has been submitted and is under review.')",
      [result.insertId]
    );

    await notifyAction(req, 'create', 'Booking', { id: result.insertId, name: guest_name || `User ${user_id}`, targetUserId: user_id });

    res.json({ message: "Booking created", id: result.insertId });
  } catch (err) { logError("booking.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { 
        room_id, 
        user_id, 
        guest_name, 
        guest_email, 
        guest_phone, 
        check_in_date, 
        check_out_date, 
        total_price,
        guests,
        status 
    } = req.body;

    await db.query(
      `UPDATE bookings SET 
        room_id=?, user_id=?, guest_name=?, guest_email=?, guest_phone=?, 
        check_in_date=?, check_out_date=?, total_price=?, guests=?, status=? 
      WHERE id=?`,
      [room_id, user_id, guest_name, guest_email, guest_phone, check_in_date, check_out_date, total_price, guests, status, req.params.id]
    );
    res.json({ message: "Booking updated" });
  } catch (err) { logError("booking.update", err.message, res); }
};

const updateStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!status) return res.status(400).json({ message: "Status required" });
        
        await db.query("UPDATE bookings SET status = ? WHERE id = ?", [status, req.params.id]);

        // Add Tracking Log
        let notes = `Booking status has been updated to ${status}.`;
        if (status === 'confirmed') notes = "Your booking has been confirmed! Please proceed with the payment.";
        if (status === 'cancelled') notes = "This booking request has been cancelled.";
        if (status === 'checked_in') notes = "Welcome! You have successfully checked in.";
        
        await db.query(
          "INSERT INTO trackings (booking_id, status, notes) VALUES (?, ?, ?)",
          [req.params.id, status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' '), notes]
        );

        const [[booking]] = await db.query("SELECT user_id, room_id FROM bookings WHERE id = ?", [req.params.id]);
        await notifyAction(req, 'status_change', 'Booking', { id: req.params.id, status, targetUserId: booking?.user_id });

        res.json({ message: "Booking status updated" });
    } catch (err) { logError("booking.updateStatus", err.message, res); }
}

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM bookings WHERE id = ?", [req.params.id]);
    res.json({ message: "Booking deleted" });
  } catch (err) { logError("booking.remove", err.message, res); }
};

const getUserBookings = async (req, res) => {
  try {
    const [items] = await db.query(`
      SELECT b.*, r.room_number, r.image, bu.name as building_name
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN buildings bu ON r.building_id = bu.id
      WHERE b.user_id = ?
      ORDER BY b.id DESC
    `, [req.user.id]);
    res.json({ items });
  } catch (err) { logError("booking.getUserBookings", err.message, res); }
};

module.exports = { getAll, getById, create, update, updateStatus, remove, getUserBookings };
