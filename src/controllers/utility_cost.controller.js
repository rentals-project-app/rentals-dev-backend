const db = require("../config/db");
const { logError } = require("../config/services");

const getAll = async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = `
      SELECT uc.*, r.room_number, b.name as building_name
      FROM utility_costs uc
      JOIN rooms r ON uc.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
    `;
    const conditions = [];
    const params = [];

    if (month) {
      conditions.push("uc.month = ?");
      params.push(month);
    }
    if (year) {
      conditions.push("uc.year = ?");
      params.push(year);
    }

    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }

    query += " ORDER BY b.name, r.room_number";

    const [list] = await db.query(query, params);
    res.json({ list });
  } catch (err) {
    logError("utility_cost.getAll", err.message, res);
  }
};

const upsert = async (req, res) => {
  try {
    const { room_id, month, year, water_usage, water_cost, electricity_usage, electricity_cost } = req.body;

    if (!room_id || !month || !year) {
      return res.status(400).json({ message: "room_id, month, and year are required" });
    }

    const [existing] = await db.query(
      "SELECT id FROM utility_costs WHERE room_id = ? AND month = ? AND year = ?",
      [room_id, month, year]
    );

    if (existing.length > 0) {
      await db.query(
        "UPDATE utility_costs SET water_usage = ?, water_cost = ?, electricity_usage = ?, electricity_cost = ? WHERE id = ?",
        [water_usage || 0, water_cost || 0, electricity_usage || 0, electricity_cost || 0, existing[0].id]
      );
      res.json({ message: "Utility cost updated", id: existing[0].id });
    } else {
      const [result] = await db.query(
        "INSERT INTO utility_costs (room_id, month, year, water_usage, water_cost, electricity_usage, electricity_cost) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [room_id, month, year, water_usage || 0, water_cost || 0, electricity_usage || 0, electricity_cost || 0]
      );
      res.json({ message: "Utility cost created", id: result.insertId });
    }
  } catch (err) {
    logError("utility_cost.upsert", err.message, res);
  }
};

const bulkUpsert = async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "items array is required" });
    }

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      for (const item of items) {
        const { room_id, month, year, water_usage, water_cost, electricity_usage, electricity_cost } = item;

        if (!room_id || !month || !year) continue;

        const [existing] = await connection.query(
          "SELECT id FROM utility_costs WHERE room_id = ? AND month = ? AND year = ?",
          [room_id, month, year]
        );

        if (existing.length > 0) {
          await connection.query(
            "UPDATE utility_costs SET water_usage = ?, water_cost = ?, electricity_usage = ?, electricity_cost = ? WHERE id = ?",
            [water_usage || 0, water_cost || 0, electricity_usage || 0, electricity_cost || 0, existing[0].id]
          );
        } else {
          await connection.query(
            "INSERT INTO utility_costs (room_id, month, year, water_usage, water_cost, electricity_usage, electricity_cost) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [room_id, month, year, water_usage || 0, water_cost || 0, electricity_usage || 0, electricity_cost || 0]
          );
        }
      }

      await connection.commit();
      res.json({ message: "Utility costs saved successfully" });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (err) {
    logError("utility_cost.bulkUpsert", err.message, res);
  }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM utility_costs WHERE id = ?", [req.params.id]);
    res.json({ message: "Utility cost deleted" });
  } catch (err) {
    logError("utility_cost.remove", err.message, res);
  }
};

module.exports = { getAll, upsert, bulkUpsert, remove };
