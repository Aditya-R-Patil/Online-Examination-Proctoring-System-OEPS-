const { checkDatabaseConnection } = require('../config/database');
const { checkDockerStatus, dockerConfig } = require('../config/docker');
const { getIceServers } = require('../config/webrtc');

async function getHealthStatus(req, res) {
  const dbStatus = await checkDatabaseConnection();
  const dockerStatus = await checkDockerStatus();
  const iceServers = getIceServers();

  const isHealthy = dbStatus.status === 'connected';

  res.status(isHealthy ? 200 : 503).json({
    service: 'Online Examination & Proctoring System (OEPS) API',
    status: isHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    database: dbStatus,
    docker: {
      status: dockerStatus,
      limits: dockerConfig.limits,
      timeouts: dockerConfig.timeouts,
      securityFlags: dockerConfig.securityFlags
    },
    webrtc: {
      iceServersCount: iceServers.length,
      turnConfigured: !!process.env.TURN_SERVER_URL
    }
  });
}

async function getDbHealthOnly(req, res) {
  const dbStatus = await checkDatabaseConnection();
  const isConnected = dbStatus.status === 'connected';
  res.status(isConnected ? 200 : 503).json(dbStatus);
}

module.exports = {
  getHealthStatus,
  getDbHealthOnly
};
