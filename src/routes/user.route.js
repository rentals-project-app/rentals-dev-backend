const express = require("express");
const router = express.Router();
const userController = require("../controllers/user.controller");
const { verifyToken, requirePermission } = require("../middleware/auth.middleware");

router.get("/",      verifyToken, requirePermission("Users.View"), userController.getAll);
router.get("/:id",  verifyToken, requirePermission("Users.View"), userController.getById);
router.post("/",     verifyToken, requirePermission("Users.Create"), userController.create);
router.put("/:id",    verifyToken, requirePermission("Users.Update"), userController.update);
router.delete("/:id", verifyToken, requirePermission("Users.Remove"), userController.remove);

module.exports = router;
