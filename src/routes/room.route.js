const express = require("express");
const router = express.Router();
const roomController = require("../controllers/room.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");
const upload = require("../config/upload");

router.get("/", roomController.getAll);
router.get("/:id", roomController.getById);
router.post("/", verifyToken, requirePermission("Rooms.Create"), upload.array("images", 10), roomController.create);
router.put("/:id", verifyToken, requirePermission("Rooms.Update"), upload.array("images", 10), roomController.update);
router.put("/:id/set-cover", verifyToken, requirePermission("Rooms.Update"), roomController.setCoverImage);
router.delete("/:id", verifyToken, requirePermission("Rooms.Remove"), roomController.remove);
router.post("/:id/view", roomController.incrementView);

module.exports = router;
