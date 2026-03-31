const db = require("../config/db");
const { logError } = require("../config/services");

const getSummary = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');

    if (isTenant) {
      // Tenant-specific stats
      const [bookings] = await db.query("SELECT COUNT(*) as total FROM bookings WHERE user_id = ?", [req.user.id]);
      const [payments] = await db.query("SELECT SUM(amount) as total FROM payments WHERE tenant_id = ? AND status = 'paid'", [req.user.id]);
      const [invoices] = await db.query("SELECT COUNT(*) as total FROM invoices WHERE tenant_id = ? AND status = 'unpaid'", [req.user.id]);
      const [maint] = await db.query("SELECT COUNT(*) as total FROM maintenance_requests WHERE tenant_id = ? AND status IN ('pending', 'in_progress')", [req.user.id]);

      res.json({
        bookings: bookings[0].total || 0,
        totalPaid: payments[0].total || 0,
        unpaidInvoices: invoices[0].total || 0,
        pendingIssues: maint[0].total || 0
      });
    } else {
      // Admin/Manager global stats
      const [rev] = await db.query("SELECT SUM(amount) as total FROM payments WHERE status = 'paid'");
      const [rooms] = await db.query("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) as occupied FROM rooms");
      const [tenants] = await db.query("SELECT COUNT(*) as total FROM tenancies WHERE status = 'Active'");
      const [maint] = await db.query("SELECT COUNT(*) as total FROM maintenance_requests WHERE status IN ('pending', 'in_progress')");

      // Monthly revenue for the last 12 months
      const [monthlyRevenue] = await db.query(`
        SELECT 
          MONTH(payment_date) as month,
          YEAR(payment_date) as year,
          SUM(amount) as total
        FROM payments
        WHERE status = 'paid' 
          AND payment_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
        GROUP BY YEAR(payment_date), MONTH(payment_date)
        ORDER BY year, month
      `);

      res.json({
        revenue: rev[0].total || 0,
        occupancy: {
          total: rooms[0].total,
          occupied: rooms[0].occupied,
          rate: rooms[0].total > 0 ? (rooms[0].occupied / rooms[0].total * 100).toFixed(1) : 0
        },
        activeTenants: tenants[0].total,
        pendingIssues: maint[0].total,
        monthly_revenue: monthlyRevenue
      });
    }
  } catch (err) { logError("stats.getSummary", err.message, res); }
};

module.exports = { getSummary };
