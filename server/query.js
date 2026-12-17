// Read-only look at the database, for report evidence without installing the sqlite3 CLI.
//   npm run db                                         -> all requests + all status updates
//   npm run db -- "SELECT * FROM requests WHERE id = 3"
// The file is opened read-only, so only SELECT-style queries can run.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.FIXTRACK_DB || path.join(serverDir, '..', 'data', 'fixtrack.db');

if (!fs.existsSync(DB_PATH)) {
  console.error(`No database at ${DB_PATH}. Run "npm start" once to create it.`);
  process.exit(1);
}

const db = new Database(DB_PATH, { readonly: true, fileMustExist: true });
const queries = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['SELECT * FROM requests ORDER BY id', 'SELECT * FROM status_updates ORDER BY id'];

console.log(`Database file: ${DB_PATH}`);
let failed = false;
for (const sql of queries) {
  console.log(`\nsqlite> ${sql}`);
  try {
    const rows = db.prepare(sql).all();
    if (rows.length) console.table(rows);
    else console.log('(no rows)');
  } catch (err) {
    console.error(`Error: ${err.message}`);
    failed = true;
  }
}
db.close();
process.exit(failed ? 1 : 0);
