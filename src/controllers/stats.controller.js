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

const getRevenueDetails = async (req, res) => {
  try {
    const isTenant = (req.user.role || '').toLowerCase().includes('tenant');
    if (isTenant) return res.status(403).json({ message: "Forbidden" });

    // 1. Revenue by Building
    const [revenueByBuilding] = await db.query(`
      SELECT 
        b.name as building_name,
        SUM(p.amount) as total_revenue
      FROM payments p
      JOIN invoices i ON p.invoice_id = i.id
      JOIN rooms r ON i.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      WHERE p.status = 'paid'
      GROUP BY b.id, b.name
    `);

    // 2. Revenue by Payment Method
    const [revenueByMethod] = await db.query(`
      SELECT 
        payment_type as method,
        SUM(amount) as total
      FROM payments
      WHERE status = 'paid'
      GROUP BY payment_type
    `);

    // 3. Collection Efficiency (Paid vs Total Invoiced for this year)
    const [efficiency] = await db.query(`
      SELECT 
        status,
        SUM(total_amount) as total
      FROM invoices
      WHERE YEAR(created_at) = YEAR(CURDATE())
      GROUP BY status
    `);

    // 4. Monthly Trend with Growth calculation
    const [monthlyTrend] = await db.query(`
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
      byBuilding: revenueByBuilding,
      byMethod: revenueByMethod,
      efficiency,
      trend: monthlyTrend
    });

  } catch (err) { logError("stats.getRevenueDetails", err.message, res); }
};

module.exports = { getSummary, getRevenueDetails };

