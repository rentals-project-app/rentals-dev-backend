const express = require("express");
const router = express.Router();
const invoiceController = require("../controllers/invoice.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/", verifyToken, invoiceController.getAll);
router.post("/", verifyToken, invoiceController.create);
router.patch("/:id/status", verifyToken, invoiceController.updateStatus);
router.delete("/:id", verifyToken, invoiceController.remove);

module.exports = router;
