const express = require("express");
const router = express.Router();
const roomController = require("../controllers/room.controller");
const { verifyToken } = require("../middleware/auth.middleware");
const upload = require("../config/upload");

router.get("/", verifyToken, roomController.getAll);
router.get("/:id", verifyToken, roomController.getById);
router.post("/", verifyToken, upload.single("image"), roomController.create);
router.put("/:id", verifyToken, upload.single("image"), roomController.update);
router.delete("/:id", verifyToken, roomController.remove);

module.exports = router;
