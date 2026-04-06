const express = require("express");
const router = express.Router();
const statsController = require("../controllers/stats.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/summary", verifyToken, requirePermission("Dashboard.View"), statsController.getSummary);
router.get("/revenue", verifyToken, requirePermission("Dashboard.View"), statsController.getRevenueDetails);

module.exports = router;
