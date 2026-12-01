const path = require('path');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

// Explicitly load server/.env regardless of execution working directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function getDatabaseConfig() {
  const missingVars = [];
  if (!process.env.DB_HOST) missingVars.push('DB_HOST');
  if (!process.env.DB_USER) missingVars.push('DB_USER');
  if (process.env.DB_PASSWORD === undefined) missingVars.push('DB_PASSWORD');
  if (!process.env.DB_NAME) missingVars.push('DB_NAME');
  if (!process.env.DB_PORT) missingVars.push('DB_PORT');

  return {
    missingVars,
    config: {
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: parseInt(process.env.DB_PORT, 10),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      connectTimeout: 10000,
      namedPlaceholders: true
    }
  };
}

const { missingVars, config: dbConfig } = getDatabaseConfig();
const pool = mysql.createPool(dbConfig);

/**
 * Health check function for MySQL Server 8.0 connectivity
 * Returns database status, version, selected database name, table count and ping latency
 */
async function checkDatabaseConnection() {
  const startTime = Date.now();

  if (missingVars.length > 0) {
    return {
      status: 'disconnected',
      message: `Missing required environment variables in server/.env: ${missingVars.join(', ')}`,
      latencyMs: 0,
      errorCode: 'ENV_CONFIG_ERROR',
      hint: `Ensure all required database variables (${missingVars.join(', ')}) are explicitly defined in server/.env.`
    };
  }

  let connection;
  try {
    connection = await pool.getConnection();
    
    // Execute ping and fetch basic server diagnostics
    await connection.ping();
    const [rows] = await connection.query(
      `SELECT 
         DATABASE() AS current_database,
         VERSION() AS server_version,
         (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()) AS total_tables`
    );

    const latencyMs = Date.now() - startTime;
    const diagnostic = rows[0] || {};

    return {
      status: 'connected',
      message: 'MySQL database connected successfully',
      latencyMs,
      database: diagnostic.current_database,
      version: diagnostic.server_version,
      tableCount: diagnostic.total_tables !== undefined ? Number(diagnostic.total_tables) : null
    };
  } catch (error) {
    const latencyMs = Date.now() - startTime;
    return {
      status: 'disconnected',
      message: `MySQL connection failed: ${error.message}`,
      latencyMs,
      errorCode: error.code || null,
      errorNo: error.errno || null,
      hint: error.code === 'ER_ACCESS_DENIED_ERROR'
        ? "Access denied. Please check your DB_USER and DB_PASSWORD in server/.env."
        : "Ensure MySQL service 'MySQL80' is running and oeps_db exists."
    };
  } finally {
    // Guarantee that connection is released back to pool even if query throws
    if (connection) {
      connection.release();
    }
  }
}

module.exports = {
  pool,
  checkDatabaseConnection
};
