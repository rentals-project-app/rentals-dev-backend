const express = require("express");
const router = express.Router();
const roleController = require("../controllers/role.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("Roles.View"), roleController.getAll);
router.get("/:id", verifyToken, requirePermission("Roles.View"), roleController.getById);
router.post("/", verifyToken, requirePermission("Roles.Create"), roleController.create);
router.put("/:id", verifyToken, requirePermission("Roles.Update"), roleController.update);
router.delete("/:id", verifyToken, requirePermission("Roles.Remove"), roleController.remove);
router.post("/:id/assign", verifyToken, requirePermission("Roles.Update"), roleController.assignUser);
router.post("/:id/unassign", verifyToken, requirePermission("Roles.Update"), roleController.unassignUser);
router.get("/:id/available-users", verifyToken, requirePermission("Roles.View"), roleController.getAvailableUsers);

module.exports = router;
