// Simple login for seeded demo users (no real SSO).
// Login returns a random token stored in the sessions table. The client sends it on each
// request as "Authorization: Bearer <token>". The role check happens here, on the server,
// for every protected request.
import crypto from 'node:crypto';
import { db } from './db.js';

const SESSION_HOURS = 12;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// Used when the username does not exist, so a wrong username takes as long as a wrong password.
const DUMMY_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

const findUserByUsername = db.prepare(
  'SELECT id, username, display_name, role, password_hash FROM users WHERE username = ?'
);
const insertSession = db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)');
const deleteSession = db.prepare('DELETE FROM sessions WHERE token = ?');
const findUserByToken = db.prepare(`
  SELECT u.id, u.username, u.display_name, u.role
  FROM sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.token = ? AND s.created_at > ?`);

/** Returns { token, user } or null if the username/password is wrong. */
export function login(username, password) {
  const user = findUserByUsername.get(username);
  const passwordOk = verifyPassword(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !passwordOk) return null;

  const token = crypto.randomBytes(32).toString('hex');
  insertSession.run(token, user.id, new Date().toISOString());
  const { password_hash, ...publicUser } = user;
  return { token, user: publicUser };
}

export function logout(token) {
  deleteSession.run(token);
}

/** Middleware for all /api routes: sets req.user (or null) from the Bearer token. */
export function loadUser(req, res, next) {
  req.user = null;
  req.token = null;
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.get('Authorization') || '');
  if (match) {
    const cutoff = new Date(Date.now() - SESSION_HOURS * 3600 * 1000).toISOString();
    const user = findUserByToken.get(match[1], cutoff);
    if (user) {
      req.user = user;
      req.token = match[1];
    }
  }
  next();
}

/** 401 if not logged in. */
export function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ errors: { auth: 'You must be logged in' } });
  next();
}

/** 401 if not logged in, 403 if logged in with a different role. */
export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ errors: { auth: 'You must be logged in' } });
    if (req.user.role !== role) {
      return res.status(403).json({ errors: { auth: `Only ${role} staff can do this` } });
    }
    next();
  };
}
