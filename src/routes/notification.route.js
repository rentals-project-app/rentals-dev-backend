const express = require("express");
const router = express.Router();
const { getNotifications, createNotification, broadcastNotification, markAsRead, markAllAsRead, clearNotifications } = require("../controllers/notification.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.use(verifyToken);

router.get("/", getNotifications);
router.post("/", requirePermission("Notification.Send"), createNotification);
router.post("/broadcast", requirePermission("Notification.Send"), broadcastNotification);
router.patch("/:id/read", markAsRead);
router.patch("/read-all", markAllAsRead);
router.delete("/", clearNotifications);

module.exports = router;
