import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, DB_PATH } from './db.js';
import { loadUser } from './auth.js';
import { seedIfEmpty } from './seed.js';
import authRoutes from './routes/auth.js';
import metaRoutes from './routes/meta.js';
import requestRoutes from './routes/requests.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
// PORT=0 lets the OS pick a free port (used by the automated tests).
const PORT = process.env.PORT !== undefined && process.env.PORT !== '' ? Number(process.env.PORT) : 3000;

if (seedIfEmpty()) console.log('Empty database: demo users and sample requests added.');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

// API
app.use('/api', loadUser);
app.use('/api/auth', authRoutes);
app.use('/api/meta', metaRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api', (req, res) => res.status(404).json({ errors: { route: 'Not found' } }));

// Front end (static HTML/CSS/JS)
app.use(express.static(publicDir));

// Errors: always the same JSON shape
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ errors: { body: 'Request body must be valid JSON' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ errors: { body: 'Request body is too large' } });
  }
  console.error(err);
  res.status(500).json({ errors: { server: 'Something went wrong' } });
});

const server = app.listen(PORT, () => {
  console.log(`FixTrack running at http://localhost:${server.address().port}`);
  console.log(`Database file: ${DB_PATH}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
