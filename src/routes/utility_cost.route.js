const express = require("express");
const router = express.Router();
const utilityCostController = require("../controllers/utility_cost.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, utilityCostController.getAll);
router.post("/", verifyToken, requirePermission("Invoice.Create"), utilityCostController.upsert);
router.post("/bulk", verifyToken, requirePermission("Invoice.Create"), utilityCostController.bulkUpsert);
router.delete("/:id", verifyToken, requirePermission("Invoice.Remove"), utilityCostController.remove);

module.exports = router;
