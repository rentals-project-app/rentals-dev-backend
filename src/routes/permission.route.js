const express = require("express");
const router = express.Router();
const permissionController = require("../controllers/permission.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/", verifyToken, requirePermission("Permissions.View"), permissionController.getAll);
router.get("/role/:roleId", verifyToken, requirePermission("Permissions.View"), permissionController.getByRole);
router.get("/user/:userId", verifyToken, requirePermission("Permissions.View"), permissionController.getByUser);
router.post("/role/:roleId", verifyToken, requirePermission("Permissions.Update"), permissionController.setRolePermissions);
router.post("/", verifyToken, requirePermission("Permissions.Create"), permissionController.create);
router.put("/:id", verifyToken, requirePermission("Permissions.Update"), permissionController.update);
router.delete("/:id", verifyToken, requirePermission("Permissions.Remove"), permissionController.remove);

module.exports = router;
