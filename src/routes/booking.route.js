const express = require("express");
const router = express.Router();
const bookingController = require("../controllers/booking.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("Booking.View"), bookingController.getAll);
router.get("/my/list", verifyToken, bookingController.getUserBookings);
router.get("/:id", verifyToken, requirePermission("Booking.View"), bookingController.getById);
router.post("/", verifyToken, requirePermission("Booking.Create"), bookingController.create);
router.put("/:id", verifyToken, requirePermission("Booking.Update"), bookingController.update);
router.patch("/:id/status", verifyToken, requirePermission("Booking.Update"), bookingController.updateStatus);
router.delete("/:id", verifyToken, requirePermission("Booking.Remove"), bookingController.remove);

module.exports = router;
