const db = require("../config/db");
const { logError } = require("../config/services");

const selectQuery = `
  SELECT up.*, u.name AS user_name, u.email AS user_email, u.avatar_url
  FROM user_profiles up LEFT JOIN users u ON u.id = up.user_id
`;

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`${selectQuery} ORDER BY up.id DESC`);
    res.json({ list });
  } catch (err) { logError("user_profile.getAll", err.message, res); }
};

const getById = async (req, res) => {
  try {
    const [list] = await db.query(`${selectQuery} WHERE up.id = ?`, [req.params.id]);
    res.json({ list });
  } catch (err) { logError("user_profile.getById", err.message, res); }
};

const getByUserId = async (req, res) => {
  try {
    const [list] = await db.query(`${selectQuery} WHERE up.user_id = ?`, [req.params.userId]);
    res.json({ list });
  } catch (err) { logError("user_profile.getByUserId", err.message, res); }
};

const create = async (req, res) => {
  try {
    const { user_id, address, id_card, emergency_contact, gender, date_of_birth } = req.body;
    if (!user_id) return res.status(400).json({ message: "user_id required" });

    const [[user]] = await db.query("SELECT id FROM users WHERE id = ?", [user_id]);
    if (!user) return res.status(400).json({ message: "User not found" });

    const [result] = await db.query(
      "INSERT INTO user_profiles (user_id, address, id_card, emergency_contact, gender, date_of_birth) VALUES (?, ?, ?, ?, ?, ?)",
      [user_id, address || null, id_card || null, emergency_contact || null, gender || 'other', date_of_birth || null]
    );
    res.json({ message: "Profile created", id: result.insertId });
  } catch (err) { logError("user_profile.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { user_id, address, id_card, emergency_contact, gender, date_of_birth } = req.body;
    if (!user_id) return res.status(400).json({ message: "user_id required" });

    await db.query(
      "UPDATE user_profiles SET user_id=?, address=?, id_card=?, emergency_contact=?, gender=?, date_of_birth=? WHERE id=?",
      [user_id, address || null, id_card || null, emergency_contact || null, gender || 'other', date_of_birth || null, req.params.id]
    );
    res.json({ message: "Profile updated" });
  } catch (err) { logError("user_profile.update", err.message, res); }
};

const updateByUserId = async (req, res) => {
  try {
    const { userId } = req.params;
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    // Tenants can only update their own profile
    if (isTenant && String(req.user.id) !== String(userId)) {
      return res.status(403).json({ message: "Forbidden. You can only update your own profile." });
    }

    const { address, id_card, emergency_contact, gender, date_of_birth } = req.body;

    if (req.file) {
      // Cleanup old avatar
      const [[old]] = await db.query("SELECT avatar_url FROM users WHERE id = ?", [userId]);
      if (old && old.avatar_url) {
        const fs = require("fs");
        const path = require("path");
        const oldPath = path.join(process.env.IMAGE_PATH || "C:/xampp/htdocs/rental_images", old.avatar_url);
        if (fs.existsSync(oldPath)) {
          try { fs.unlinkSync(oldPath); } catch (e) { console.error("Error deleting old avatar:", e); }
        }
      }
      await db.query("UPDATE users SET avatar_url = ? WHERE id = ?", [req.file.filename, userId]);
    }
    const [[exists]] = await db.query("SELECT id FROM user_profiles WHERE user_id = ?", [userId]);
    
    if (exists) {
      await db.query(
        "UPDATE user_profiles SET address=?, id_card=?, emergency_contact=?, gender=?, date_of_birth=? WHERE user_id=?",
        [address || null, id_card || null, emergency_contact || null, gender || 'other', date_of_birth || null, userId]
      );
      res.json({ message: "Profile updated" });
    } else {
      await db.query(
        "INSERT INTO user_profiles (user_id, address, id_card, emergency_contact, gender, date_of_birth) VALUES (?, ?, ?, ?, ?, ?)",
        [userId, address || null, id_card || null, emergency_contact || null, gender || 'other', date_of_birth || null]
      );
      res.json({ message: "Profile created" });
    }
  } catch (err) { logError("user_profile.updateByUserId", err.message, res); }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM user_profiles WHERE id = ?", [req.params.id]);
    res.json({ message: "Profile deleted" });
  } catch (err) { logError("user_profile.remove", err.message, res); }
};

module.exports = { getAll, getById, getByUserId, create, update, updateByUserId, remove };
