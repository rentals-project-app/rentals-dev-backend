const express = require("express");
const router = express.Router();
const trackingController = require("../controllers/tracking.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/booking/:id", verifyToken, requirePermission("Track.View"), trackingController.getByBooking);
router.get("/recent",      verifyToken, requirePermission("Track.View"), trackingController.getRecent);
router.get("/public/status",           trackingController.getPublicStatus);
router.post("/",           verifyToken, requirePermission("Track.Create"), trackingController.create);

module.exports = router;
