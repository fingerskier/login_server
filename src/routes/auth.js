const { Router } = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { renderLogin, renderRegister } = require('../views/auth');

const router = Router();
const SALT_ROUNDS = 12;

// ── helpers ──────────────────────────────────────────────────────────
function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn },
  );
}

async function resolveApp(req) {
  const appKey = req.query.app || req.body?.app;
  if (!appKey) return null;
  return db.findAppByKey(appKey);
}

function redirectUrl(app) {
  return app?.redirect_uri || '/';
}

// ── GET /login ───────────────────────────────────────────────────────
router.get('/login', async (req, res) => {
  const app = await resolveApp(req);
  res.send(renderLogin({ app, error: null, query: req.query }));
});

// ── POST /login ──────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const app = await resolveApp(req);

  if (!email || !password) {
    return res.status(400).send(
      renderLogin({ app, error: 'Email and password are required.', query: req.body }),
    );
  }

  const user = await db.findUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).send(
      renderLogin({ app, error: 'Invalid email or password.', query: req.body }),
    );
  }

  const token = signToken(user);

  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });

  const dest = redirectUrl(app);
  const separator = dest.includes('?') ? '&' : '?';
  res.redirect(`${dest}${separator}token=${encodeURIComponent(token)}`);
});

// ── GET /register ────────────────────────────────────────────────────
router.get('/register', async (req, res) => {
  const app = await resolveApp(req);
  res.send(renderRegister({ app, error: null, query: req.query }));
});

// ── POST /register ───────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  const { email, password, display_name } = req.body;
  const app = await resolveApp(req);

  if (!email || !password) {
    return res.status(400).send(
      renderRegister({ app, error: 'Email and password are required.', query: req.body }),
    );
  }

  const existing = await db.findUserByEmail(email);
  if (existing) {
    return res.status(409).send(
      renderRegister({ app, error: 'An account with that email already exists.', query: req.body }),
    );
  }

  const hash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await db.createUser(email, hash, display_name);

  const token = signToken(user);

  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });

  const dest = redirectUrl(app);
  const separator = dest.includes('?') ? '&' : '?';
  res.redirect(`${dest}${separator}token=${encodeURIComponent(token)}`);
});

// ── GET /logout ──────────────────────────────────────────────────────
router.get('/logout', (req, res) => {
  res.clearCookie('token');
  res.redirect(req.query.redirect || '/login');
});

// ── GET /verify — API endpoint for apps to verify a token ────────────
router.get('/verify', (req, res) => {
  const token = req.query.token || req.cookies?.token;
  if (!token) return res.status(401).json({ valid: false });

  try {
    const payload = jwt.verify(token, config.jwt.secret);
    res.json({ valid: true, user: { id: payload.sub, email: payload.email } });
  } catch {
    res.status(401).json({ valid: false });
  }
});

module.exports = router;
