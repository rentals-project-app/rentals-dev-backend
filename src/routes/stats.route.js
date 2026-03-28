const express = require("express");
const router = express.Router();
const statsController = require("../controllers/stats.controller");
const { verifyToken } = require("../middleware/auth.middleware");

router.get("/summary", verifyToken, statsController.getSummary);

module.exports = router;
