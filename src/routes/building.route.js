const express = require("express");
const router = express.Router();
const buildingController = require("../controllers/building.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

const upload = require("../config/upload");

router.get("/", buildingController.getAll);
router.get("/:id", buildingController.getById);
router.post("/", verifyToken, requirePermission("Buildings.Create"), upload.single("image"), buildingController.create);
router.put("/:id", verifyToken, requirePermission("Buildings.Update"), upload.single("image"), buildingController.update);
router.delete("/:id", verifyToken, requirePermission("Buildings.Remove"), buildingController.remove);

module.exports = router;
