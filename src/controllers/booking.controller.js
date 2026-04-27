const db = require("../config/db");
const { logError, createNotification, notifyAction } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 5;
    const offset = (page - 1) * limit;

    let whereClause = "";
    const params = [];

    if (isTenant) {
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
  } catch (err) { logError("booking.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    let query = `
      SELECT b.*, r.room_number, r.cover_image as image, bu.name as building_name, bu.address as building_address
      FROM bookings b
      LEFT JOIN rooms r ON b.room_id = r.id
      LEFT JOIN buildings bu ON r.building_id = bu.id
      WHERE b.id = ?
    `;
    const params = [req.params.id];

    if (isTenant) {
      query += " AND b.user_id = ?";
      params.push(req.user.id);
    }

    const [[item]] = await db.query(query, params);
    if (!item) return res.status(404).json({ message: "Booking not found" });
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

    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    const finalUserId = isTenant ? req.user.id : (user_id || null);

    if (!room_id && !finalUserId && !guest_name) {
        return res.status(400).json({ message: "Room and guest info required" });
    }

    const [result] = await db.query(
      `INSERT INTO bookings 
      (room_id, user_id, guest_name, guest_email, guest_phone, check_in_date, check_out_date, total_price, guests, status) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [room_id, finalUserId, isTenant ? (req.user.name || null) : (guest_name || null), isTenant ? (req.user.email || null) : (guest_email || null), guest_phone || null, check_in_date, check_out_date, total_price || 0, guests || 1]
    );

    // Mark room as booked
    await db.query("UPDATE rooms SET status = 'booked' WHERE id = ?", [room_id]);

    // Initial Tracking Log
    await db.query(
      "INSERT INTO trackings (booking_id, status, notes) VALUES (?, 'Booking Received', 'Your booking request has been submitted and is under review.')",
      [result.insertId]
    );

    // Get full booking details for the "Perfect" notification
    const [[details]] = await db.query(`
      SELECT b.*, r.room_number, r.rent_price, bu.name as building_name
      FROM bookings b
      JOIN rooms r ON b.room_id = r.id
      JOIN buildings bu ON r.building_id = bu.id
      WHERE b.id = ?
    `, [result.insertId]);

    await notifyAction(req, 'create', 'Booking', { 
      ...details,
      targetUserId: finalUserId 
    });

    res.json({ message: "Booking created", id: result.insertId });
  } catch (err) { logError("booking.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      const [[booking]] = await db.query("SELECT user_id FROM bookings WHERE id = ?", [req.params.id]);
      if (!booking || booking.user_id !== req.user.id) {
        return res.status(403).json({ message: "Forbidden. You can only update your own bookings." });
      }
    }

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

        const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

        if (isTenant) {
          const [[booking]] = await db.query("SELECT user_id FROM bookings WHERE id = ?", [req.params.id]);
          if (!booking || booking.user_id !== req.user.id) {
            return res.status(403).json({ message: "Forbidden. You can only update your own bookings." });
          }
        }

        await db.query("UPDATE bookings SET status = ? WHERE id = ?", [status, req.params.id]);

        const [[booking]] = await db.query("SELECT user_id, room_id FROM bookings WHERE id = ?", [req.params.id]);

        // Add Tracking Log
        let notes = `Booking status has been updated to ${status}.`;
        if (status === 'confirmed') notes = "Your booking has been confirmed! Please proceed with the payment.";
        if (status === 'cancelled' || status === 'rejected') {
          notes = status === 'cancelled' ? "This booking request has been cancelled." : "This booking request has been rejected.";
          if (booking?.room_id) await db.query("UPDATE rooms SET status = 'available' WHERE id = ?", [booking.room_id]);
        }
        if (status === 'checked_in') {
          // Auto-create tenancy from booking
          const [[bk]] = await db.query(
            "SELECT b.room_id, b.user_id, b.check_in_date, b.check_out_date, r.deposit FROM bookings b JOIN rooms r ON b.room_id = r.id WHERE b.id = ?",
            [req.params.id]
          );
          if (bk) {
            // Check if tenancy already exists for this user+room
            const [[existingTenancy]] = await db.query(
              "SELECT id FROM tenancies WHERE tenant_id = ? AND room_id = ? AND status = 'active'",
              [bk.user_id, bk.room_id]
            );
            if (!existingTenancy) {
              await db.query(
                "INSERT INTO tenancies (room_id, tenant_id, start_date, end_date, deposit, status) VALUES (?, ?, ?, ?, ?, 'active')",
                [bk.room_id, bk.user_id, bk.check_in_date, bk.check_out_date, bk.deposit || 0]
              );
              await db.query("UPDATE rooms SET status = 'occupied' WHERE id = ?", [bk.room_id]);
            }
          }
          notes = "Welcome! You have successfully checked in. Your tenancy is now active.";
        }

        await db.query(
          "INSERT INTO trackings (booking_id, status, notes) VALUES (?, ?, ?)",
          [req.params.id, status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' '), notes]
        );

        const [[roomInfo]] = await db.query("SELECT room_number FROM rooms WHERE id = ?", [booking?.room_id]);

        await notifyAction(req, 'status_change', 'Booking', { 
          id: req.params.id, 
          status, 
          room_number: roomInfo?.room_number,
          targetUserId: booking?.user_id 
        });

        res.json({ message: "Booking status updated" });
    } catch (err) { logError("booking.updateStatus", err.message, res); }
}

const remove = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    const [[booking]] = await db.query("SELECT user_id, room_id FROM bookings WHERE id = ?", [req.params.id]);
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    if (isTenant && booking.user_id !== req.user.id) {
      return res.status(403).json({ message: "Forbidden. You can only delete your own bookings." });
    }

    await db.query("DELETE FROM bookings WHERE id = ?", [req.params.id]);

    if (booking.room_id) {
      // Check if room has other active bookings
      const [[otherBookings]] = await db.query(
        "SELECT COUNT(*) as count FROM bookings WHERE room_id = ? AND status NOT IN ('cancelled', 'rejected')",
        [booking.room_id]
      );
      if (otherBookings.count === 0) {
        await db.query("UPDATE rooms SET status = 'available' WHERE id = ?", [booking.room_id]);
      }
    }

    res.json({ message: "Booking deleted" });
  } catch (err) { logError("booking.remove", err.message, res); }
};

const getUserBookings = async (req, res) => {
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
  } catch (err) { logError("booking.getUserBookings", err.message, res); }
};

module.exports = { getAll, getById, create, update, updateStatus, remove, getUserBookings };
