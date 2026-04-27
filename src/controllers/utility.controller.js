const db = require("../config/db");
const { logError } = require("../config/services");

// ─── Rates ──────────────────────────────────────────────────────────────
const getRates = async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM utility_rates ORDER BY type");
    res.json({ rates: rows });
  } catch (err) {
    logError("utility.getRates", err.message, res);
  }
};

const updateRates = async (req, res) => {
  try {
    const { rates } = req.body;
    if (!rates || !Array.isArray(rates)) {
      return res.status(400).json({ message: "rates array required" });
    }
    for (const r of rates) {
      const [existing] = await db.query("SELECT id FROM utility_rates WHERE type = ?", [r.type]);
      if (existing.length > 0) {
        await db.query("UPDATE utility_rates SET price_per_unit = ? WHERE type = ?", [r.price_per_unit, r.type]);
      } else {
        await db.query("INSERT INTO utility_rates (type, price_per_unit) VALUES (?, ?)", [r.type, r.price_per_unit]);
      }
    }
    res.json({ message: "Rates updated" });
  } catch (err) {
    logError("utility.updateRates", err.message, res);
  }
};

// ─── Utilities ──────────────────────────────────────────────────────────
const getAll = async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = `
      SELECT u.*, r.room_number, r.name as room_custom_name, b.name as building_name
      FROM utilities u
      JOIN rooms r ON u.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
    `;
    const conditions = [];
    const params = [];

    if (month) { conditions.push("u.month = ?"); params.push(parseInt(month)); }
    if (year) { conditions.push("u.year = ?"); params.push(parseInt(year)); }

    if (conditions.length > 0) query += " WHERE " + conditions.join(" AND ");
    query += " ORDER BY b.name, r.room_number";

    const [list] = await db.query(query, params);
    res.json({ list });
  } catch (err) {
    logError("utility.getAll", err.message, res);
  }
};

const bulkUpsert = async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "items array required" });
    }

    // Fetch current rates
    const [rateRows] = await db.query("SELECT type, price_per_unit FROM utility_rates");
    const rates = {};
    rateRows.forEach(r => { rates[r.type] = parseFloat(r.price_per_unit); });
    const waterRate = rates.water ?? 0.50;
    const elecRate = rates.electricity ?? 0.25;

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      for (const item of items) {
        const { room_id, month, year, water_previous, water_current, electricity_previous, electricity_current } = item;
        if (!room_id || !month || !year) continue;

        const waterDiff = (parseFloat(water_current) || 0) - (parseFloat(water_previous) || 0);
        const elecDiff = (parseFloat(electricity_current) || 0) - (parseFloat(electricity_previous) || 0);
        const waterUsage = waterDiff >= 0 ? waterDiff : (parseFloat(water_current) || 0);
        const elecUsage = elecDiff >= 0 ? elecDiff : (parseFloat(electricity_current) || 0);
        const waterTotal = +(waterUsage * waterRate).toFixed(2);
        const elecTotal = +(elecUsage * elecRate).toFixed(2);
        const totalAmount = +(waterTotal + elecTotal).toFixed(2);

        const [existing] = await connection.query(
          "SELECT id FROM utilities WHERE room_id = ? AND month = ? AND year = ?",
          [room_id, month, year]
        );

        if (existing.length > 0) {
          await connection.query(
            `UPDATE utilities SET water_previous=?, water_current=?, electricity_previous=?, electricity_current=?,
             water_total=?, electricity_total=?, total_amount=? WHERE id=?`,
            [water_previous||0, water_current||0, electricity_previous||0, electricity_current||0,
             waterTotal, elecTotal, totalAmount, existing[0].id]
          );
        } else {
          await connection.query(
            `INSERT INTO utilities (room_id, month, year, water_previous, water_current,
             electricity_previous, electricity_current, water_total, electricity_total, total_amount)
             VALUES (?,?,?,?,?,?,?,?,?,?)`,
            [room_id, month, year, water_previous||0, water_current||0,
             electricity_previous||0, electricity_current||0, waterTotal, elecTotal, totalAmount]
          );
        }

        if (req.query.update_invoices === 'true') {
           await connection.query(
             `UPDATE invoices 
              SET utility_amount = ?,
                  total_amount = rent_amount + ?
              WHERE room_id = ? AND month = ? AND year = ?`,
             [totalAmount, totalAmount, room_id, month, year]
           );
        }
      }

      await connection.commit();
      res.json({ message: "Utilities saved" });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (err) {
    logError("utility.bulkUpsert", err.message, res);
  }
};

const remove = async (req, res) => {
  try {
    await db.query("DELETE FROM utilities WHERE id = ?", [req.params.id]);
    res.json({ message: "Deleted" });
  } catch (err) {
    logError("utility.remove", err.message, res);
  }
};

module.exports = { getRates, updateRates, getAll, bulkUpsert, remove };
