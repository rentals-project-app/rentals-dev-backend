const db = require('../config/db');
const { logError } = require('../config/services');

const getRevenueReport = async (req, res) => {
    try {
        const { year = new Date().getFullYear() } = req.query;
        
        // Monthly revenue for a specific year
        const [rows] = await db.query(`
            SELECT 
                month,
                SUM(rent_amount) as rent_revenue,
                SUM(utility_amount) as utility_revenue,
                SUM(total_amount) as total_revenue
            FROM invoices
            WHERE year = ? AND status = 'paid'
            GROUP BY month
            ORDER BY month ASC
        `, [year]);

        res.json(rows);
    } catch (err) { logError("report.getRevenue", err.message, res); }
};

const getOccupancyReport = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT 
                status,
                COUNT(*) as count
            FROM rooms
            GROUP BY status
        `);

        // Get count per building
        const [buildingRows] = await db.query(`
            SELECT 
                b.name as building_name,
                COUNT(r.id) as total_rooms,
                SUM(CASE WHEN r.status = 'occupied' THEN 1 ELSE 0 END) as occupied_rooms
            FROM buildings b
            LEFT JOIN rooms r ON b.id = r.building_id
            GROUP BY b.id
        `);

        res.json({ general: rows, buildings: buildingRows });
    } catch (err) { logError("report.getOccupancy", err.message, res); }
};

const getMaintenanceReport = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT 
                status,
                COUNT(*) as count
            FROM maintenance_requests
            GROUP BY status
        `);
        res.json(rows);
    } catch (err) { logError("report.getMaintenance", err.message, res); }
};

const getGeneralSummary = async (req, res) => {
    try {
        const [[totals]] = await db.query(`
            SELECT 
                (SELECT COUNT(*) FROM users) as total_users,
                (SELECT COUNT(*) FROM rooms) as total_rooms,
                (SELECT COUNT(*) FROM buildings) as total_buildings,
                (SELECT SUM(total_amount) FROM invoices WHERE status = 'paid') as total_revenue_all_time,
                (SELECT COUNT(*) FROM rooms WHERE status = 'available') as available_rooms
        `);
        res.json(totals);
    } catch (err) { logError("report.getSummary", err.message, res); }
};

module.exports = {
    getRevenueReport,
    getOccupancyReport,
    getMaintenanceReport,
    getGeneralSummary
};
