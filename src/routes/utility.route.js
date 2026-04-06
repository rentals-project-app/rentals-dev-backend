const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/utility.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/rates", verifyToken, ctrl.getRates);
router.put("/rates", verifyToken, requirePermission("Invoice.Create"), ctrl.updateRates);
router.get("/", verifyToken, ctrl.getAll);
router.post("/bulk", verifyToken, requirePermission("Invoice.Create"), ctrl.bulkUpsert);
router.delete("/:id", verifyToken, requirePermission("Invoice.Remove"), ctrl.remove);

module.exports = router;
