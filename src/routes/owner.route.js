const express = require('express');
const router = express.Router();
const controller = require('../controllers/owner.controller');
const { verifyToken, requirePermission } = require('../middleware/auth.middleware');
const upload = require('../config/upload');

router.get('/public', controller.getPublic);
router.get('/', verifyToken, requirePermission('Users.View'), controller.getAll);
router.get('/:id', verifyToken, requirePermission('Users.View'), controller.getById);
router.post('/', verifyToken, requirePermission('Users.Create'), upload.single('bank_qr_code'), controller.create);
router.put('/:id', verifyToken, requirePermission('Users.Update'), upload.single('bank_qr_code'), controller.update);
router.delete('/:id', verifyToken, requirePermission('Users.Remove'), controller.remove);

module.exports = router;
