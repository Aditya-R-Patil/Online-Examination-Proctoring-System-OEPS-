const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

async function initDatabase() {
  const host = process.env.DB_HOST || 'localhost';
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const dbName = process.env.DB_NAME || 'oeps_db';

  console.log(`=======================================================`);
  console.log(` OEPS Database Initializer`);
  console.log(` Target Host: ${host}:${port}`);
  console.log(` Target Database: ${dbName}`);
  console.log(` User: ${user}`);
  console.log(`=======================================================`);

  let connection;

  try {
    // 1. Connect without selecting database first (to create database if needed)
    connection = await mysql.createConnection({
      host,
      user,
      password,
      port,
      multipleStatements: true
    });

    console.log(`[1/3] Connected to MySQL server successfully.`);

    // 2. Read schema.sql
    const schemaPath = path.join(__dirname, '../../database/schema.sql');
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found at: ${schemaPath}`);
    }

    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    console.log(`[2/3] Executing schema.sql...`);

    await connection.query(schemaSql);
    console.log(`[3/3] schema.sql executed successfully!`);

    // 3. Verify created tables
    await connection.changeUser({ database: dbName });
    const [tables] = await connection.query(`SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'`);

    console.log(`\nVerified Tables in [${dbName}]:`);
    console.log(`-------------------------------------------------------`);
    tables.forEach((row, idx) => {
      const tableName = Object.values(row)[0];
      console.log(` ${String(idx + 1).padStart(2, ' ')}. ${tableName}`);
    });
    console.log(`-------------------------------------------------------`);
    console.log(`Total Tables Created: ${tables.length} / 14 required.`);

    if (tables.length === 14) {
      console.log(`Database schema initialization is 100% COMPLETE & VERIFIED.`);
    } else {
      console.warn(`Warning: Expected 14 tables, found ${tables.length}. Please check logs.`);
    }

  } catch (error) {
    console.error(`\nDatabase initialization failed:`, error.message);
    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error(`Tip: Check DB_PASSWORD in server/.env or execute schema.sql directly in MySQL Workbench.`);
    }
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

initDatabase();
