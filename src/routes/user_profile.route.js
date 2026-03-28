const express = require("express");
const router = express.Router();
const c = require("../controllers/user_profile.controller");
const upload = require("../config/upload");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/",              verifyToken, c.getAll);
router.get("/:id",           verifyToken, c.getById);
router.get("/user/:userId",  verifyToken, c.getByUserId);
router.post("/",             verifyToken, c.create);
router.put("/:id",           verifyToken, c.update);

// Notice: adding upload.single('avatar') here:
router.put("/user/:userId",  verifyToken, upload.single("avatar"), c.updateByUserId);

router.delete("/:id",        verifyToken, c.remove);

module.exports = router;
