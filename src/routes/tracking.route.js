const express = require("express");
const router = express.Router();
const trackingController = require("../controllers/tracking.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/booking/:id", verifyToken, trackingController.getByBooking);
router.get("/recent",      verifyToken, trackingController.getRecent);
router.get("/public/status",           trackingController.getPublicStatus);
router.post("/",           verifyToken, requirePermission("Track.Create"), trackingController.create);

module.exports = router;
