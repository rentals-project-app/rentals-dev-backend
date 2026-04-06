const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/payment.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");
const upload = require("../config/upload");

router.get("/", verifyToken, paymentController.getAll);
router.get("/:id", verifyToken, paymentController.getById);
router.get("/:id/slips", verifyToken, paymentController.getSlips);
router.post("/", verifyToken, upload.single("slip"), paymentController.create);
router.post("/:id/slip", verifyToken, requirePermission("Payment.Create"), upload.single("image"), paymentController.uploadSlip);

module.exports = router;
