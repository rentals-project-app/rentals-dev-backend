const express = require("express");
const router = express.Router();
const { getNotifications, createNotification, broadcastNotification, markAsRead, markAllAsRead, clearNotifications } = require("../controllers/notification.controller");
const { verifyToken } = require("../middleware/auth.middleware");

// All notification routes are protected
router.use(verifyToken);

router.get("/", getNotifications);
router.post("/", createNotification);
router.post("/broadcast", broadcastNotification);
router.patch("/:id/read", markAsRead);
router.patch("/read-all", markAllAsRead);
router.delete("/", clearNotifications);

module.exports = router;
