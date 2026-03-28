const express = require("express");
const router = express.Router();
const buildingController = require("../controllers/building.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/", verifyToken, buildingController.getAll);
router.get("/:id", verifyToken, buildingController.getById);
router.post("/", verifyToken, buildingController.create);
router.put("/:id", verifyToken, buildingController.update);
router.delete("/:id", verifyToken, buildingController.remove);

module.exports = router;
