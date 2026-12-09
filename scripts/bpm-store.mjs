import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openBpmStore(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS track_bpms (
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      release_id TEXT NOT NULL,
      track TEXT NOT NULL,
      bpm REAL NOT NULL CHECK (bpm BETWEEN 20 AND 350),
      PRIMARY KEY (account_id, release_id, track)
    );
  `);
  const account = db.prepare('INSERT INTO accounts VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET username=excluded.username');
  const list = db.prepare('SELECT track, bpm FROM track_bpms WHERE account_id=? AND release_id=?');
  const save = db.prepare('INSERT INTO track_bpms VALUES (?, ?, ?, ?) ON CONFLICT(account_id, release_id, track) DO UPDATE SET bpm=excluded.bpm');
  const remove = db.prepare('DELETE FROM track_bpms WHERE account_id=? AND release_id=? AND track=?');
  return {
    ensureAccount(id, username) { account.run(id, username); },
    list(id, release) { return Object.fromEntries(list.all(id, release).map(row => [row.track, row.bpm])); },
    save(id, release, track, bpm) {
      if (bpm === null) remove.run(id, release, track);
      else save.run(id, release, track, bpm);
    },
    close() { db.close(); }
  };
}
