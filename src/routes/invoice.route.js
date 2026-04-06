const express = require("express");
const router = express.Router();
const invoiceController = require("../controllers/invoice.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, invoiceController.getAll);
router.post("/", verifyToken, requirePermission("Invoice.Create"), invoiceController.create);
router.put("/:id", verifyToken, requirePermission("Invoice.Update"), invoiceController.update);
router.patch("/:id/status", verifyToken, requirePermission("Invoice.Update"), invoiceController.updateStatus);
router.delete("/:id", verifyToken, requirePermission("Invoice.Remove"), invoiceController.remove);

module.exports = router;
