const express = require("express");
const router = express.Router();
const tenancyController = require("../controllers/tenancy.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/",      verifyToken, tenancyController.getAll);
router.post("/",     verifyToken, tenancyController.create);
router.put("/:id",    verifyToken, tenancyController.update);
router.delete("/:id", verifyToken, tenancyController.remove);

module.exports = router;
