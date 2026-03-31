const express = require("express");
const router = express.Router();
const tenancyController = require("../controllers/tenancy.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/",      verifyToken, requirePermission("Tenants.View"), tenancyController.getAll);
router.post("/",     verifyToken, requirePermission("Tenants.Create"), tenancyController.create);
router.put("/:id",    verifyToken, requirePermission("Tenants.Update"), tenancyController.update);
router.patch("/:id/checkout", verifyToken, requirePermission("Tenants.Update"), tenancyController.checkout);
router.delete("/:id", verifyToken, requirePermission("Tenants.Remove"), tenancyController.remove);

module.exports = router;
