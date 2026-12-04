import { Router } from 'express';
import { login, logout, requireLogin } from '../auth.js';

const router = Router();

// POST /api/auth/login  { username, password } -> { token, user }
router.post('/login', (req, res) => {
  const { username, password } = req.body ?? {};
  const errors = {};
  if (typeof username !== 'string' || !username.trim()) errors.username = 'Username is required';
  if (typeof password !== 'string' || !password) errors.password = 'Password is required';
  if (Object.keys(errors).length) return res.status(400).json({ errors });

  const result = login(username.trim(), password);
  if (!result) return res.status(401).json({ errors: { auth: 'Invalid username or password' } });
  res.json(result);
});

// POST /api/auth/logout
router.post('/logout', requireLogin, (req, res) => {
  logout(req.token);
  res.status(204).end();
});

// GET /api/auth/me
router.get('/me', requireLogin, (req, res) => {
  res.json({ user: req.user });
});

export default router;
