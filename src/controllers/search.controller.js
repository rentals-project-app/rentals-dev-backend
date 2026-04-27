const db = require("../config/db");
const { logError } = require("../config/services");

const searchAll = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) return res.json({ buildings: [], rooms: [], tenants: [] });

    const searchPattern = `%${q}%`;

    // 1. Search Buildings
    const [buildings] = await db.query(
      "SELECT id, name, address, 'building' as type FROM buildings WHERE name LIKE ? OR address LIKE ? LIMIT 5",
      [searchPattern, searchPattern]
    );

    // 2. Search Rooms
    const [rooms] = await db.query(
      `SELECT r.id, r.room_number, b.name as building_name, 'room' as type 
       FROM rooms r 
       JOIN buildings b ON r.building_id = b.id 
       WHERE r.room_number LIKE ? OR b.name LIKE ? 
       LIMIT 5`,
      [searchPattern, searchPattern]
    );

    // 3. Search Tenants
    const [tenants] = await db.query(
      `SELECT u.id, u.name, u.email, 'tenant' as type 
       FROM users u 
       JOIN user_roles ur ON u.id = ur.user_id 
       JOIN roles ro ON ur.role_id = ro.id 
       WHERE ro.name LIKE '%tenant%' AND (u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?) 
       LIMIT 5`,
      [searchPattern, searchPattern, searchPattern]
    );

    res.json({ buildings, rooms, tenants });
  } catch (err) { logError("search.searchAll", err.message, res); }
};

module.exports = { searchAll };
