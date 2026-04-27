require("dotenv").config({ path: __dirname + "/.env" });
const express = require("express");
const cors = require("cors");
const userRoutes        = require("./src/routes/user.route");
const ownerRoutes       = require("./src/routes/owner.route");
const userProfileRoutes = require("./src/routes/user_profile.route");
const authRoutes        = require("./src/routes/auth.route");
const buildingRoutes    = require("./src/routes/building.route");
const roomRoutes        = require("./src/routes/room.route");
const tenancyRoutes     = require("./src/routes/tenancy.route");
const invoiceRoutes     = require("./src/routes/invoice.route");
const paymentRoutes     = require("./src/routes/payment.route");
const maintenanceRoutes = require("./src/routes/maintenance.route");
const statsRoutes       = require("./src/routes/stats.route");
const bookingRoutes     = require("./src/routes/booking.route");
const notificationRoutes = require("./src/routes/notification.route");
const trackingRoutes    = require("./src/routes/tracking.route");
const roleRoutes        = require("./src/routes/role.route");
const permissionRoutes  = require("./src/routes/permission.route");
const activityLogsRoutes = require("./src/routes/activity_logs.route");
const favoriteRoutes     = require("./src/routes/favorite.route");
const utilityRoutes      = require("./src/routes/utility.route");
const utilityCostRoutes  = require("./src/routes/utility_cost.route");
const telegramRoutes     = require("./src/routes/telegram");
const telegramNotifyRoutes = require("./src/routes/telegram-notify");
const reportRoutes       = require("./src/routes/report.route");
const searchRoutes       = require("./src/routes/search.route");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.send("Hello Express Latest");
});

app.use("/api/users",        userRoutes);
app.use("/api/owners",       ownerRoutes);
app.use("/api/user-profiles", userProfileRoutes);
app.use("/api/auth",          authRoutes);
app.use("/api/buildings",     buildingRoutes);
app.use("/api/rooms",         roomRoutes);
app.use("/api/tenancies",     tenancyRoutes);
app.use("/api/invoices",      invoiceRoutes);
app.use("/api/payments",      paymentRoutes);
app.use("/api/maintenance",   maintenanceRoutes);
app.use("/api/stats",         statsRoutes);
app.use("/api/bookings",      bookingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/trackings',     trackingRoutes);
app.use('/api/roles',         roleRoutes);
app.use('/api/permissions',   permissionRoutes);
app.use('/api/activity-logs', activityLogsRoutes);
app.use('/api/favorites',     favoriteRoutes);
app.use('/api/utilities', utilityRoutes);
app.use('/api/utility-costs', utilityCostRoutes);
app.use('/api/telegram', telegramRoutes);
app.use('/api/telegram-notify', telegramNotifyRoutes); // Fixed duplicate path
app.use('/api/reports', reportRoutes);
app.use('/api/search', searchRoutes);

// Triggering Server Restart to apply new .env settings for Mail Service...

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});