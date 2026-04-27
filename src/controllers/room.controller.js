const db = require("../config/db");
const { logError, notifyAction } = require("../config/services");
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();

const IMAGE_DIR = process.env.IMAGE_PATH || 'C:/xampp/htdocs/rental_images';

const generateQrCode = (roomId, roomNumber) => {
  const hash = crypto.createHash('md5').update(`ROOM-${roomId}-${roomNumber}-${Date.now()}`).digest('hex').substring(0, 12).toUpperCase();
  return `RM-${roomId}-${hash}`;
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
      whereClause = "WHERE r.room_number LIKE ? OR b.name LIKE ?";
      params = [`%${search}%`, `%${search}%`];
    }

    // Get Total Count
    const [[{ total }]] = await db.query(`
      SELECT COUNT(*) as total 
      FROM rooms r
      LEFT JOIN buildings b ON r.building_id = b.id
      ${whereClause}
    `, params);

    // Get Paginated List
    const [list] = await db.query(`
      SELECT r.*, b.name as building_name, b.qr_code as building_qr_code,
             b.location, b.map_url,
             o.contact_name as owner_name, o.company_name as owner_company
      FROM rooms r
      LEFT JOIN buildings b ON r.building_id = b.id
      LEFT JOIN owners o ON b.owner_id = o.id
      ${whereClause}
      ORDER BY r.id DESC
      LIMIT ? OFFSET ?
    `, [...params, limit, offset]);

    res.json({ 
      list, 
      total, 
      page, 
      limit, 
      totalPages: Math.ceil(total / limit) 
    });
  } catch (err) { logError("room.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    // Increment view count
    await db.query("UPDATE rooms SET view_count = view_count + 1 WHERE id = ?", [req.params.id]);

    const [[item]] = await db.query(`
      SELECT r.*, b.name as building_name, b.address as building_address,
             b.location, b.map_url
      FROM rooms r
      LEFT JOIN buildings b ON r.building_id = b.id
      WHERE r.id = ?
    `, [req.params.id]);
    
    if (item) {
        // Get current tenants
        const [tenants] = await db.query(`
            SELECT t.*, u.name as user_name, u.email as user_email, u.phone as user_phone
            FROM tenancies t
            JOIN users u ON t.tenant_id = u.id
            WHERE t.room_id = ? AND t.status = 'active'
        `, [req.params.id]);
        item.current_tenants = tenants;

        // Get all room images
        const [images] = await db.query("SELECT * FROM room_images WHERE room_id = ?", [req.params.id]);
        item.images = images;
    }
    
    res.json({ item });
  } catch (err) { logError("room.getById", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { building_id, room_number, name, status, rent_price, deposit, floor, type } = req.body;
    const files = req.files || [];
    const firstImage = files.length > 0 ? files[0].filename : null;
    
    if (!building_id || !room_number) return res.status(400).json({ message: "Building and room number required" });

    const autoQr = generateQrCode(0, room_number);

    const [result] = await db.query(
      "INSERT INTO rooms (building_id, room_number, name, status, rent_price, deposit, floor, type, cover_image, qr_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [building_id, room_number, name || null, status || 'available', rent_price || 0, deposit || 0, floor || null, type || 'small', firstImage, autoQr]
    );

    const roomId = result.insertId;

    // Save all images to room_images table
    if (files.length > 0) {
      const imageValues = files.map(file => [roomId, file.filename]);
      await db.query("INSERT INTO room_images (room_id, image) VALUES ?", [imageValues]);
    }

    const qrCode = generateQrCode(roomId, room_number);
    await db.query("UPDATE rooms SET qr_code = ? WHERE id = ?", [qrCode, roomId]);

    await notifyAction(req, 'create', 'Room', { id: roomId, room_number, building_id });

    res.json({ message: "Room created", id: roomId, images: files.map(f => f.filename), qr_code: qrCode });
  } catch (err) { logError("room.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { building_id, room_number, name, status, rent_price, deposit, floor, type } = req.body;
    const files = req.files || [];
    const qrCode = generateQrCode(req.params.id, room_number);
    
    // Update basic room info
    await db.query(
      "UPDATE rooms SET building_id=?, room_number=?, name=?, status=?, rent_price=?, deposit=?, floor=?, type=?, qr_code=? WHERE id=?",
      [building_id, room_number, name || null, status, rent_price, deposit || 0, floor || null, type || 'small', qrCode, req.params.id]
    );

    // If new images are uploaded, add them to room_images
    if (files.length > 0) {
      const imageValues = files.map(file => [req.params.id, file.filename]);
      await db.query("INSERT INTO room_images (room_id, image) VALUES ?", [imageValues]);

      // Update main image to the first new one if it was null
      const [[current]] = await db.query("SELECT cover_image FROM rooms WHERE id = ?", [req.params.id]);
      if (!current.cover_image) {
        await db.query("UPDATE rooms SET cover_image = ? WHERE id = ?", [files[0].filename, req.params.id]);
      }
    }

    await notifyAction(req, 'update', 'Room', { id: req.params.id, room_number });

    res.json({ message: "Room updated", qr_code: qrCode });
  } catch (err) { logError("room.update", err.message, res); }
};

const setCoverImage = async (req, res) => {
  try {
    const { image } = req.body;
    const roomId = req.params.id;

    if (!image) return res.status(400).json({ message: "Image filename required" });

    // Validate that this image actually belongs to this room (prevent cross-room hijacking)
    const [[exists]] = await db.query("SELECT id FROM room_images WHERE room_id = ? AND image = ?", [roomId, image]);
    if (!exists) return res.status(404).json({ message: "Image not found in this room gallery" });

    // Update the room's cover image
    await db.query("UPDATE rooms SET cover_image = ? WHERE id = ?", [image, roomId]);

    await notifyAction(req, 'update', 'Room Cover', { id: roomId, image });

    res.json({ message: "Cover image updated successfully" });
  } catch (err) { logError("room.setCoverImage", err.message, res); }
};

const remove = async (req, res) => {
  try {
    const roomId = req.params.id;

    // 1. Get all associated images before deletion
    const [[room]] = await db.query("SELECT cover_image FROM rooms WHERE id = ?", [roomId]);
    const [extraImages] = await db.query("SELECT image FROM room_images WHERE room_id = ?", [roomId]);

    const filesToDelete = new Set();
    if (room?.cover_image) filesToDelete.add(room.cover_image);
    extraImages.forEach(img => filesToDelete.add(img.image));

    // 2. Delete the record (FK should handle room_images if CASCADE is on, but we'll be explicit if needed)
    // Actually, we must delete from DB first or after? 
    // Best to delete files AFTER DB success so we don't lose files if DB fails.
    
    await db.query("DELETE FROM rooms WHERE id = ?", [roomId]);
    
    // 3. Physically delete the files
    filesToDelete.forEach(filename => {
       const fullPath = path.join(IMAGE_DIR, filename);
       if (fs.existsSync(fullPath)) {
         try {
           fs.unlinkSync(fullPath);
         } catch (err) {
           console.error(`Failed to delete file: ${fullPath}`, err);
         }
       }
    });

    await notifyAction(req, 'delete', 'Room', { id: roomId });

    res.json({ message: "Room and associated images deleted" });
  } catch (err) { logError("room.remove", err.message, res); }
};

const incrementView = async (req, res) => {
  try {
    const roomId = req.params.id;
    await db.query("UPDATE rooms SET view_count = view_count + 1 WHERE id = ?", [roomId]);
    res.json({ message: "View count incremented successfully" });
  } catch (err) { logError("room.incrementView", err.message, res); }
};

module.exports = { getAll, getById, create, update, remove, setCoverImage, incrementView };
