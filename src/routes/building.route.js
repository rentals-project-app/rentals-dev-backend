const express = require("express");
const router = express.Router();
const buildingController = require("../controllers/building.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("Buildings.View"), buildingController.getAll);
router.get("/:id", verifyToken, requirePermission("Buildings.View"), buildingController.getById);
router.post("/", verifyToken, requirePermission("Buildings.Create"), buildingController.create);
router.put("/:id", verifyToken, requirePermission("Buildings.Update"), buildingController.update);
router.delete("/:id", verifyToken, requirePermission("Buildings.Remove"), buildingController.remove);

module.exports = router;
