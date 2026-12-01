const { checkDatabaseConnection, pool } = require('../config/database');

async function runTest() {
  console.log('====================================================');
  console.log(' OEPS MySQL Database Connection Verification');
  console.log('====================================================');

  let exitCode = 0;

  try {
    const result = await checkDatabaseConnection();

    if (result.status === 'connected') {
      console.log('Status:       CONNECTED [SUCCESS]');
      console.log(`Database:     ${result.database}`);
      console.log(`Version:      ${result.version}`);
      console.log(`Total Tables: ${result.tableCount} / 14`);
      console.log(`Latency:      ${result.latencyMs} ms`);
      console.log('====================================================');
      console.log('Verification PASSED: MySQL Server 8.0 pool is ready.');
      exitCode = 0;
    } else {
      console.error('Status:       DISCONNECTED [FAILED]');
      console.error(`Message:      ${result.message}`);
      if (result.errorCode) console.error(`Error Code:   ${result.errorCode}`);
      if (result.hint) console.error(`Hint:         ${result.hint}`);
      console.log('====================================================');
      console.error('Verification FAILED: Please check server/.env settings.');
      exitCode = 1;
    }
  } catch (error) {
    console.error('Status:       UNHANDLED EXCEPTION [FAILED]');
    console.error(`Error:        ${error.message}`);
    console.log('====================================================');
    exitCode = 1;
  } finally {
    try {
      await pool.end();
    } catch (poolErr) {
      console.error(`Error closing pool: ${poolErr.message}`);
    }
    process.exit(exitCode);
  }
}

runTest();
