const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/payment.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("Payment.View"), paymentController.getAll);
router.post("/", verifyToken, requirePermission("Payment.Create"), paymentController.create);

module.exports = router;
