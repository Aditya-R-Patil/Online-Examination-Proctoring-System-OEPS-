const { pool } = require('../config/database');

async function runPhase6Migration() {
  console.log('[Migration] Checking Phase 6 schema enhancements...');
  let connection;
  try {
    connection = await pool.getConnection();

    // 1. Check allowed_languages in coding_problems
    const [cols] = await connection.query("SHOW COLUMNS FROM coding_problems LIKE 'allowed_languages'");
    if (cols.length === 0) {
      await connection.query("ALTER TABLE coding_problems ADD COLUMN allowed_languages JSON DEFAULT NULL AFTER memory_limit_mb");
      console.log('[Migration] Added allowed_languages to coding_problems');
    }

    // 2. Check audit columns in coding_submissions
    const [subCols] = await connection.query("SHOW COLUMNS FROM coding_submissions LIKE 'error_message'");
    if (subCols.length === 0) {
      await connection.query(`
        ALTER TABLE coding_submissions 
        ADD COLUMN error_message TEXT DEFAULT NULL AFTER score,
        ADD COLUMN test_cases_passed INT NOT NULL DEFAULT 0 AFTER error_message,
        ADD COLUMN test_cases_total INT NOT NULL DEFAULT 0 AFTER test_cases_passed,
        ADD COLUMN execution_time_ms INT DEFAULT NULL AFTER test_cases_total
      `);
      console.log('[Migration] Added error_message, test_cases_passed, test_cases_total, execution_time_ms to coding_submissions');
    }

    console.log('[Migration] Phase 6 schema check complete.');
  } catch (error) {
    console.error('[Migration] Migration error:', error);
    throw error;
  } finally {
    if (connection) connection.release();
  }
}

if (require.main === module) {
  runPhase6Migration()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { runPhase6Migration };
