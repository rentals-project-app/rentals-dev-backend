const express = require('express');
const router = express.Router();
const favoriteController = require('../controllers/favorite.controller');
const { verifyToken } = require('../middleware/auth.middleware');

// All favorite routes require authentication
router.use(verifyToken);

router.post('/toggle', favoriteController.toggleFavorite);
router.get('/', favoriteController.getFavorites);

module.exports = router;
