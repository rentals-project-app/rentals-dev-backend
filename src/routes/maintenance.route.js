const express = require("express");
const router = express.Router();
const maintenanceController = require("../controllers/maintenance.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/", verifyToken, maintenanceController.getAll);
router.post("/", verifyToken, maintenanceController.create);
router.patch("/:id/status", verifyToken, maintenanceController.updateStatus);
router.delete("/:id", verifyToken, maintenanceController.remove);

module.exports = router;
