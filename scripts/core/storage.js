import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function openStorage(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > 1) throw new Error('Unsupported database schema version');
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
    if (version === 0) {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec(readFileSync(new URL('../migrations/001.sql', import.meta.url), 'utf8'));
        db.exec('PRAGMA user_version=1; COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
    return db;
  } catch (error) { db.close(); throw error; }
}
