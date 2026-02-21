const { Pool } = require('pg');
const config = require('../config');

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool(config.pg);
  }
  return pool;
}

async function init() {
  const p = getPool();
  await p.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      email         VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      display_name  VARCHAR(255),
      created_at    TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await p.query(`
    CREATE TABLE IF NOT EXISTS apps (
      id            SERIAL PRIMARY KEY,
      app_key       VARCHAR(128) UNIQUE NOT NULL,
      name          VARCHAR(255) NOT NULL,
      redirect_uri  TEXT NOT NULL,
      logo_url      TEXT,
      primary_color VARCHAR(7) DEFAULT '#3366ff',
      created_at    TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

async function findUserByEmail(email) {
  const { rows } = await getPool().query(
    'SELECT * FROM users WHERE email = $1',
    [email],
  );
  return rows[0] || null;
}

async function createUser(email, passwordHash, displayName) {
  const { rows } = await getPool().query(
    `INSERT INTO users (email, password_hash, display_name)
     VALUES ($1, $2, $3) RETURNING *`,
    [email, passwordHash, displayName || null],
  );
  return rows[0];
}

async function findAppByKey(appKey) {
  const { rows } = await getPool().query(
    'SELECT * FROM apps WHERE app_key = $1',
    [appKey],
  );
  return rows[0] || null;
}

async function close() {
  if (pool) await pool.end();
}

module.exports = { init, findUserByEmail, createUser, findAppByKey, close };
