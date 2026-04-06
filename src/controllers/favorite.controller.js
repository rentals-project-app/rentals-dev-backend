const db = require('../config/db');

exports.toggleFavorite = async (req, res) => {
  const { roomId } = req.body;
  const userId = req.user.id;

  if (!roomId) {
    return res.status(400).json({ message: "Room ID is required" });
  }

  try {
    // Check if already favorited
    const [existing] = await db.query(
      "SELECT id FROM room_favorites WHERE user_id = ? AND room_id = ?",
      [userId, roomId]
    );

    if (existing.length > 0) {
      // Remove
      await db.query("DELETE FROM room_favorites WHERE id = ?", [existing[0].id]);
      return res.json({ message: "Removed from favorites", isFavorite: false });
    } else {
      // Add
      await db.query(
        "INSERT INTO room_favorites (user_id, room_id) VALUES (?, ?)",
        [userId, roomId]
      );
      return res.status(201).json({ message: "Added to favorites", isFavorite: true });
    }
  } catch (error) {
    console.error("Error toggling favorite:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

exports.getFavorites = async (req, res) => {
  const userId = req.user.id;

  try {
    const [rows] = await db.query(`
      SELECT r.*, b.name as building_name, b.address as building_address
      FROM rooms r
      JOIN room_favorites f ON r.id = f.room_id
      LEFT JOIN buildings b ON r.building_id = b.id
      WHERE f.user_id = ?
      ORDER BY f.created_at DESC
    `, [userId]);

    res.json(rows);
  } catch (error) {
    console.error("Error fetching favorites:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
