// Opens the SQLite database file (created on first run) and applies the schema.
// Because the data lives in a file, it survives a server restart.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));

export const DB_PATH = process.env.FIXTRACK_DB || path.join(serverDir, '..', 'data', 'fixtrack.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('foreign_keys = ON');
db.exec(fs.readFileSync(path.join(serverDir, 'schema.sql'), 'utf8'));
