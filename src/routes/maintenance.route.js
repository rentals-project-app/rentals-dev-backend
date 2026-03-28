const express = require("express");
const router = express.Router();
const maintenanceController = require("../controllers/maintenance.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("Maintenance.View"), maintenanceController.getAll);
router.post("/", verifyToken, requirePermission("Maintenance.Create"), maintenanceController.create);
router.patch("/:id/status", verifyToken, requirePermission("Maintenance.Update"), maintenanceController.updateStatus);
router.delete("/:id", verifyToken, requirePermission("Maintenance.Remove"), maintenanceController.remove);

module.exports = router;
