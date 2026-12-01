const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
const { pool } = require('../config/database');

async function run() {
  const connection = await pool.getConnection();
  try {
    console.log('Modifying users.status ENUM...');
    await connection.query(`
      ALTER TABLE users 
      MODIFY COLUMN status ENUM('pending', 'active', 'suspended', 'deleted') NOT NULL DEFAULT 'pending'
    `);

    // Check if deleted_at exists on users
    const [userCols] = await connection.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at'
    `);
    if (userCols.length === 0) {
      console.log('Adding users.deleted_at column...');
      await connection.query(`ALTER TABLE users ADD COLUMN deleted_at DATETIME DEFAULT NULL AFTER status`);
    } else {
      console.log('users.deleted_at column already exists.');
    }

    console.log('Modifying exams.status ENUM...');
    await connection.query(`
      ALTER TABLE exams 
      MODIFY COLUMN status ENUM('draft', 'scheduled', 'active', 'completed', 'archived', 'deleted') NOT NULL DEFAULT 'draft'
    `);

    // Check if deleted_at exists on exams
    const [examCols] = await connection.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'exams' AND COLUMN_NAME = 'deleted_at'
    `);
    if (examCols.length === 0) {
      console.log('Adding exams.deleted_at column...');
      await connection.query(`ALTER TABLE exams ADD COLUMN deleted_at DATETIME DEFAULT NULL AFTER status`);
    } else {
      console.log('exams.deleted_at column already exists.');
    }

    console.log('Phase 8 migration executed successfully.');
  } finally {
    connection.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
