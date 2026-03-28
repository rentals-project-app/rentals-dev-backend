const express = require("express");
const router = express.Router();
const roomController = require("../controllers/room.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");
const upload = require("../config/upload");

router.get("/", verifyToken, requirePermission("Rooms.View"), roomController.getAll);
router.get("/:id", verifyToken, requirePermission("Rooms.View"), roomController.getById);
router.post("/", verifyToken, requirePermission("Rooms.Create"), upload.single("image"), roomController.create);
router.put("/:id", verifyToken, requirePermission("Rooms.Update"), upload.single("image"), roomController.update);
router.delete("/:id", verifyToken, requirePermission("Rooms.Remove"), roomController.remove);

module.exports = router;
