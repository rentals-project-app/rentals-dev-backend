const db = require("../config/db");
const { logError, createNotification, notifyAction } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const [list] = await db.query(`
      SELECT b.*, u.name as manager_name,
      (SELECT COUNT(*) FROM rooms WHERE building_id = b.id) as total_rooms
      FROM buildings b
      LEFT JOIN users u ON b.manager_id = u.id
      ORDER BY b.id DESC
    `);
    res.json({ list });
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
    const { name, address, manager_id } = req.body;
    if (!name) return res.status(400).json({ message: "Name is required" });

    const [result] = await db.query(
      "INSERT INTO buildings (name, address, manager_id) VALUES (?, ?, ?)",
      [name, address, manager_id]
    );
    await notifyAction(req, 'create', 'Building', { id: result.insertId, name });

    res.json({ message: "Building created", id: result.insertId });
  } catch (err) { logError("building.create", err.message, res); }
};

const update = async (req, res) => {
  try {
    const { name, address, manager_id } = req.body;
    await db.query(
      "UPDATE buildings SET name=?, address=?, manager_id=? WHERE id=?",
      [name, address, manager_id, req.params.id]
    );
    await notifyAction(req, 'update', 'Building', { id: req.params.id, name });

    res.json({ message: "Building updated" });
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
