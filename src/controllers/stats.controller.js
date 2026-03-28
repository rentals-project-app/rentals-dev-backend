const db = require("../config/db");
const { logError } = require("../config/services");

const getSummary = async (req, res) => {
  try {
    // 1. Total Revenue (Paid payments)
    const [rev] = await db.query("SELECT SUM(amount) as total FROM payments WHERE status = 'paid'");
    
    // 2. Occupancy Rate
    const [rooms] = await db.query("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) as occupied FROM rooms");
    
    // 3. Active Tenants
    const [tenants] = await db.query("SELECT COUNT(*) as total FROM tenancies WHERE status = 'Active'");
    
    // 4. Pending Maintenance
    const [maint] = await db.query("SELECT COUNT(*) as total FROM maintenance_requests WHERE status IN ('pending', 'in_progress')");

    res.json({
      revenue: rev[0].total || 0,
      occupancy: {
        total: rooms[0].total,
        occupied: rooms[0].occupied,
        rate: rooms[0].total > 0 ? (rooms[0].occupied / rooms[0].total * 100).toFixed(1) : 0
      },
      activeTenants: tenants[0].total,
      pendingIssues: maint[0].total
    });
  } catch (err) { logError("stats.getSummary", err.message, res); }
};

module.exports = { getSummary };
