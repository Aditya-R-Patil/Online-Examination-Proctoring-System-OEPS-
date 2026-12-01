const express = require('express');
const { getHealthStatus, getDbHealthOnly } = require('../controllers/healthController');

const router = express.Router();

router.get('/health', getHealthStatus);
router.get('/health/db', getDbHealthOnly);

module.exports = router;
