const express = require("express");
const router = express.Router();
const bookingController = require("../controllers/booking.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/", verifyToken, bookingController.getAll);
router.get("/my/list", verifyToken, bookingController.getUserBookings);
router.get("/:id", verifyToken, bookingController.getById);
router.post("/", verifyToken, bookingController.create);
router.put("/:id", verifyToken, bookingController.update);
router.patch("/:id/status", verifyToken, bookingController.updateStatus);
router.delete("/:id", verifyToken, bookingController.remove);

module.exports = router;
