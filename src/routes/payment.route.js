const express = require("express");
const router = express.Router();
const paymentController = require("../controllers/payment.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/", verifyToken, paymentController.getAll);
router.post("/", verifyToken, paymentController.create);

module.exports = router;
