const express = require("express");
const router = express.Router();
const activityLogsController = require("../controllers/activity_logs.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("ActivityLogs.View"), activityLogsController.getAll);
router.post("/", verifyToken, requirePermission("ActivityLogs.Create"), activityLogsController.create);
router.delete("/clear", verifyToken, requirePermission("ActivityLogs.Remove"), activityLogsController.clear);
router.delete("/:id", verifyToken, requirePermission("ActivityLogs.Remove"), activityLogsController.remove);

module.exports = router;
