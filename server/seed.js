// Demo users and sample requests.
//   npm run seed    -> adds demo data only if the database is empty
//   npm run reset   -> deletes ALL data and re-seeds
// The server also calls seedIfEmpty() on start, so a fresh clone works right away.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { db, DB_PATH } from './db.js';
import { hashPassword } from './auth.js';

export const DEMO_PASSWORD = 'demo1234';

const DEMO_USERS = [
  { username: 'student1', display_name: 'Student One', role: 'requester' },
  { username: 'staff1', display_name: 'Staff One', role: 'requester' },
  { username: 'maint1', display_name: 'Maintenance One', role: 'maintenance' },
];

// [title, building, category, priority, description, reporter, daysAgo, [status changes]]
const SAMPLE_REQUESTS = [
  ['Projector not turning on', 'B2', 'IT/Projector', 'High',
    'The projector in room 204 shows no power light. Lectures are affected.', 'student1', 6,
    [['In Progress', 'Checked the power cable; replacement lamp ordered.'],
     ['Resolved', 'Lamp replaced and projector tested.']]],
  ['Water leak under sink', 'B1', 'Plumbing', 'Urgent',
    'Water is leaking under the sink in the ground floor restroom and spreading on the floor.', 'staff1', 4,
    [['In Progress', 'Plumber on site, water supply closed.']]],
  ['AC too loud in lab', 'B3', 'AC', 'Medium',
    'The air conditioner in lab 3.10 makes a loud rattling noise.', 'student1', 3, []],
  ['Broken chair in library', 'B5', 'Furniture', 'Low',
    'One chair near the window has a broken leg.', 'student1', 2, []],
  ['Flickering lights in corridor', 'B4', 'Electrical', 'Medium',
    'Lights on the second floor corridor flicker all day.', 'staff1', 1, []],
  ['Wi-Fi not working in room 210', 'B2', 'IT/Projector', 'Medium',
    'Laptops cannot connect to the campus network in room 210 since Monday.', 'staff1', 5, []],
  ['Whiteboard coming off the wall', 'B2', 'Furniture', 'High',
    'The whiteboard in room 105 is hanging from one bracket and could fall.', 'student1', 2.5,
    [['In Progress', 'Area taped off; carpenter booked for tomorrow.']]],
  ['Power socket sparking', 'B6', 'Electrical', 'Urgent',
    'The wall socket next to the printer in the staff office sparks when anything is plugged in.', 'staff1', 0.5, []],
];

export function seedIfEmpty() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (n > 0) return false;

  const insertUser = db.prepare(
    'INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)'
  );
  const insertRequest = db.prepare(`
    INSERT INTO requests (title, building, category, priority, description, status, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertUpdate = db.prepare(`
    INSERT INTO status_updates (request_id, from_status, to_status, note, updated_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`);

  db.transaction(() => {
    const ids = {};
    for (const u of DEMO_USERS) {
      ids[u.username] = Number(insertUser.run(u.username, u.display_name, hashPassword(DEMO_PASSWORD), u.role).lastInsertRowid);
    }
    for (const [title, building, category, priority, description, reporter, daysAgo, changes] of SAMPLE_REQUESTS) {
      const created = Date.now() - daysAgo * 86400000;
      const finalStatus = changes.length ? changes[changes.length - 1][0] : 'Open';
      const lastChange = new Date(created + changes.length * 3600000).toISOString();
      const requestId = insertRequest.run(title, building, category, priority, description, finalStatus,
        ids[reporter], new Date(created).toISOString(), lastChange).lastInsertRowid;
      let from = 'Open';
      changes.forEach(([to, note], i) => {
        insertUpdate.run(requestId, from, to, note, ids.maint1, new Date(created + (i + 1) * 3600000).toISOString());
        from = to;
      });
    }
  })();
  return true;
}

export function resetDatabase() {
  db.transaction(() => {
    db.exec(`
      DELETE FROM status_updates;
      DELETE FROM requests;
      DELETE FROM sessions;
      DELETE FROM users;
      DELETE FROM sqlite_sequence;`);
  })();
}

// Run directly: node server/seed.js [--reset]
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.includes('--reset')) {
    resetDatabase();
    console.log('All data deleted.');
  }
  console.log(seedIfEmpty()
    ? `Seeded demo data into ${DB_PATH} (password for all demo users: ${DEMO_PASSWORD})`
    : 'Database already has users; nothing seeded. Use "npm run reset" to start over.');
}
