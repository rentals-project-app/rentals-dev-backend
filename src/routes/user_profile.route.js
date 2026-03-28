const express = require("express");
const router = express.Router();
const c = require("../controllers/user_profile.controller");
const upload = require("../config/upload");

router.get("/",              c.getAll);
router.get("/:id",           c.getById);
router.get("/user/:userId",  c.getByUserId);
router.post("/",             c.create);
router.put("/:id",           c.update);

// Notice: adding upload.single('avatar') here:
router.put("/user/:userId",  upload.single("avatar"), c.updateByUserId);

router.delete("/:id",        c.remove);

module.exports = router;
