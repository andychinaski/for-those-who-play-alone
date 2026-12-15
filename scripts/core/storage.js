import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export const schemaVersion = 3;
export function openStorage(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > schemaVersion) throw new Error('Unsupported database schema version');
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
    if (version < schemaVersion) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (let i=version+1; i<=schemaVersion; i++) {
          const file = String(i).padStart(3,'0')+'.sql';
          db.exec(readFileSync(new URL('../migrations/'+file, import.meta.url), 'utf8'));
        }
        db.exec('PRAGMA user_version='+schemaVersion+'; COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
    return db;
  } catch (error) { db.close(); throw error; }
}
