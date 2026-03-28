const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/payment.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");
const upload = require("../config/upload");

router.get("/", verifyToken, requirePermission("Payment.View"), paymentController.getAll);
router.get("/:id", verifyToken, requirePermission("Payment.View"), paymentController.getById);
router.get("/:id/slips", verifyToken, requirePermission("Payment.View"), paymentController.getSlips);
router.post("/", verifyToken, requirePermission("Payment.Create"), upload.single("slip"), paymentController.create);
router.post("/:id/slip", verifyToken, requirePermission("Payment.Create"), upload.single("image"), paymentController.uploadSlip);

module.exports = router;
