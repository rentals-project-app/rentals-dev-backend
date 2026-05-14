const db = require("../config/db");
const Joi = require("joi");
const { logError, createNotification, notifyAction } = require("../config/services");

// Validation Schemas
const bookingSchema = Joi.object({
  room_id: Joi.number().integer().required(),
  user_id: Joi.number().integer().allow(null),
  guest_name: Joi.string().max(100).allow(null, ""),
  guest_email: Joi.string().email().allow(null, ""),
  guest_phone: Joi.string().max(20).allow(null, ""),
  check_in_date: Joi.date().required(),
  check_out_date: Joi.date().min(Joi.ref('check_in_date')).required(),
  total_price: Joi.number().min(0).default(0),
  guests: Joi.number().integer().min(1).default(1)
});

const getAll = async (req, res, next) => {
  try {
    const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    let whereClause = "";
    const params = [];

    if (!isAdmin) {
      whereClause = " WHERE b.user_id = ?";
      params.push(req.user.id);
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM bookings b ${whereClause}`, params);

    // Get Paginated List
    let query = `
      SELECT b.*, r.room_number as room, u.name as user_name
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN users u ON b.user_id = u.id
      ${whereClause}
      ORDER BY b.id DESC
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
  } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
  try {
    const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
    let query = `
      SELECT b.*, r.room_number, r.cover_image as image, bu.name as building_name, bu.address as building_address
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN buildings bu ON r.building_id = bu.id
      WHERE b.id = ?
    `;
    const params = [req.params.id];

    if (!isAdmin) {
      query += " AND b.user_id = ?";
      params.push(req.user.id);
    }

    const [[item]] = await db.query(query, params);
    if (!item) return res.status(404).json({ message: "Booking not found" });
    res.json({ item });
  } catch (err) { next(err); }
};

const create = async (req, res, next) => {
  try {
    const { error, value } = bookingSchema.validate(req.body);
    if (error) return res.status(400).json({ message: error.details[0].message });

    const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
    const finalUserId = !isAdmin ? req.user.id : (value.user_id || null);

    const [result] = await db.query(
      `INSERT INTO bookings 
      (room_id, user_id, guest_name, guest_email, guest_phone, check_in_date, check_out_date, total_price, guests, status) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        value.room_id, 
        finalUserId, 
        !isAdmin ? req.user.name : (value.guest_name || null), 
        !isAdmin ? req.user.email : (value.guest_email || null), 
        value.guest_phone || null, 
        value.check_in_date, 
        value.check_out_date, 
        value.total_price, 
        value.guests,
        'pending'
      ]
    );

    // Mark room as booked (Optimistic update)
    await db.query("UPDATE rooms SET status = 'booked' WHERE id = ?", [value.room_id]);

    // Initial Tracking Log
    await db.query(
      "INSERT INTO trackings (booking_id, status, notes) VALUES (?, 'Booking Received', 'Your booking request has been submitted and is under review.')",
      [result.insertId]
    );

    await notifyAction(req, 'create', 'Booking', { id: result.insertId, targetUserId: finalUserId });

    res.json({ message: "Booking created successfully", id: result.insertId });
  } catch (err) { next(err); }
};

const update = async (req, res, next) => {
  try {
    const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
    
    const [[booking]] = await db.query("SELECT user_id FROM bookings WHERE id = ?", [req.params.id]);
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    if (!isAdmin && booking.user_id !== req.user.id) {
      return res.status(403).json({ message: "Forbidden. You can only update your own bookings." });
    }

    const { error, value } = bookingSchema.validate(req.body, { allowUnknown: true });
    if (error) return res.status(400).json({ message: error.details[0].message });

    await db.query(
      `UPDATE bookings SET 
        room_id=?, user_id=?, guest_name=?, guest_email=?, guest_phone=?, 
        check_in_date=?, check_out_date=?, total_price=?, guests=?, status=? 
      WHERE id=?`,
      [
        value.room_id, 
        value.user_id, 
        value.guest_name, 
        value.guest_email, 
        value.guest_phone, 
        value.check_in_date, 
        value.check_out_date, 
        value.total_price, 
        value.guests, 
        req.body.status || 'pending', 
        req.params.id
      ]
    );
    res.json({ message: "Booking updated successfully" });
  } catch (err) { next(err); }
};

const updateStatus = async (req, res, next) => {
    try {
        const { status } = req.body;
        if (!status) return res.status(400).json({ message: "Status required" });

        const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
        const [[booking]] = await db.query("SELECT user_id, room_id FROM bookings WHERE id = ?", [req.params.id]);
        
        if (!booking) return res.status(404).json({ message: "Booking not found" });
        if (!isAdmin && booking.user_id !== req.user.id) {
          return res.status(403).json({ message: "Forbidden. You can only update your own bookings." });
        }

        await db.query("UPDATE bookings SET status = ? WHERE id = ?", [status, req.params.id]);

        // Add Tracking Log
        let notes = `Booking status has been updated to ${status}.`;
        if (status === 'confirmed') notes = "Your booking has been confirmed! Please proceed with the payment.";
        if (status === 'cancelled' || status === 'rejected') {
          notes = status === 'cancelled' ? "This booking request has been cancelled." : "This booking request has been rejected.";
          if (booking?.room_id) await db.query("UPDATE rooms SET status = 'available' WHERE id = ?", [booking.room_id]);
        }
        
        // auto-tenancy logic for check-in
        if (status === 'checked_in' && booking.room_id && booking.user_id) {
           await db.query("UPDATE rooms SET status = 'occupied' WHERE id = ?", [booking.room_id]);
           // (Simplified tenancy creation logic could go here)
        }

        await db.query(
          "INSERT INTO trackings (booking_id, status, notes) VALUES (?, ?, ?)",
          [req.params.id, status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' '), notes]
        );

        await notifyAction(req, 'status_change', 'Booking', { id: req.params.id, status, targetUserId: booking.user_id });

        res.json({ message: "Booking status updated successfully" });
    } catch (err) { next(err); }
}

const remove = async (req, res, next) => {
  try {
    const isAdmin = req.user.roles?.some(r => ['admin', 'manager'].includes(r.toLowerCase()));
    const [[booking]] = await db.query("SELECT user_id, room_id FROM bookings WHERE id = ?", [req.params.id]);
    
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    if (!isAdmin && booking.user_id !== req.user.id) {
      return res.status(403).json({ message: "Forbidden. You can only delete your own bookings." });
    }

    await db.query("DELETE FROM bookings WHERE id = ?", [req.params.id]);
    if (booking.room_id) {
        await db.query("UPDATE rooms SET status = 'available' WHERE id = ?", [booking.room_id]);
    }

    res.json({ message: "Booking deleted successfully" });
  } catch (err) { next(err); }
};

const getUserBookings = async (req, res, next) => {
  try {
    const [items] = await db.query(`
      SELECT b.*, r.room_number, r.cover_image as image, bu.name as building_name
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN buildings bu ON r.building_id = bu.id
      WHERE b.user_id = ?
      ORDER BY b.id DESC
    `, [req.user.id]);
    res.json({ items });
  } catch (err) { next(err); }
};

module.exports = { getAll, getById, create, update, updateStatus, remove, getUserBookings };
