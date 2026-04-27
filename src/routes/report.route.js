const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { verifyToken } = require('../middleware/auth.middleware');

router.get('/revenue', verifyToken, reportController.getRevenueReport);
router.get('/occupancy', verifyToken, reportController.getOccupancyReport);
router.get('/maintenance', verifyToken, reportController.getMaintenanceReport);
router.get('/summary', verifyToken, reportController.getGeneralSummary);

module.exports = router;
