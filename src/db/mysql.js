const mysql = require('mysql2/promise');
const config = require('../config');

let pool;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...config.mysql,
      waitForConnections: true,
      connectionLimit: 10,
    });
  }
  return pool;
}

async function init() {
  const p = getPool();
  await p.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      email         VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      display_name  VARCHAR(255),
      created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await p.query(`
    CREATE TABLE IF NOT EXISTS apps (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      app_key       VARCHAR(128) UNIQUE NOT NULL,
      name          VARCHAR(255) NOT NULL,
      redirect_uri  TEXT NOT NULL,
      logo_url      TEXT,
      primary_color VARCHAR(7) DEFAULT '#3366ff',
      created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function findUserByEmail(email) {
  const [rows] = await getPool().query(
    'SELECT * FROM users WHERE email = ?',
    [email],
  );
  return rows[0] || null;
}

async function createUser(email, passwordHash, displayName) {
  const [result] = await getPool().query(
    `INSERT INTO users (email, password_hash, display_name)
     VALUES (?, ?, ?)`,
    [email, passwordHash, displayName || null],
  );
  return { id: result.insertId, email, display_name: displayName || null };
}

async function findAppByKey(appKey) {
  const [rows] = await getPool().query(
    'SELECT * FROM apps WHERE app_key = ?',
    [appKey],
  );
  return rows[0] || null;
}

async function close() {
  if (pool) await pool.end();
}

module.exports = { init, findUserByEmail, createUser, findAppByKey, close };
