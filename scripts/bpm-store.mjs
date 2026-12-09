import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const columns = db => new Set(db.prepare('PRAGMA table_info(track_bpms)').all().map(row => row.name));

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
      title TEXT NOT NULL DEFAULT '',
      artist TEXT NOT NULL DEFAULT '',
      track_position TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (account_id, release_id, track)
    );
    CREATE TABLE IF NOT EXISTS playlist_docs (
      account_id INTEGER PRIMARY KEY REFERENCES accounts(id),
      data TEXT NOT NULL
    );
  `);
  // Databases created by earlier versions lack the optional metadata columns.
  const existing = columns(db);
  for (const name of ['title', 'artist', 'track_position']) {
    if (!existing.has(name)) db.exec(`ALTER TABLE track_bpms ADD COLUMN ${name} TEXT NOT NULL DEFAULT ''`);
  }
  const account = db.prepare('INSERT INTO accounts VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET username=excluded.username');
  const list = db.prepare('SELECT track, bpm FROM track_bpms WHERE account_id=? AND release_id=?');
  const all = db.prepare('SELECT release_id, track, bpm, title, artist, track_position FROM track_bpms WHERE account_id=? ORDER BY release_id, track');
  const save = db.prepare('INSERT INTO track_bpms (account_id, release_id, track, bpm, title, artist, track_position) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, release_id, track) DO UPDATE SET bpm=excluded.bpm, title=excluded.title, artist=excluded.artist, track_position=excluded.track_position');
  const remove = db.prepare('DELETE FROM track_bpms WHERE account_id=? AND release_id=? AND track=?');
  const readPlaylists = db.prepare('SELECT data FROM playlist_docs WHERE account_id=?');
  const writePlaylists = db.prepare('INSERT INTO playlist_docs VALUES (?, ?) ON CONFLICT(account_id) DO UPDATE SET data=excluded.data');
  const text = value => typeof value === 'string' ? value.slice(0, 256) : '';
  const parse = value => {
    try { const data = JSON.parse(value); return Array.isArray(data) ? data : []; }
    catch { return []; }
  };
  return {
    ensureAccount(id, username) { account.run(id, username); },
    list(id, release) { return Object.fromEntries(list.all(id, release).map(row => [row.track, row.bpm])); },
    entries(id) {
      return all.all(id).map(row => ({
        release: row.release_id,
        track: row.track,
        bpm: row.bpm,
        title: row.title,
        artist: row.artist,
        position: row.track_position
      }));
    },
    save(id, release, track, bpm, meta = {}) {
      if (bpm === null) { remove.run(id, release, track); return; }
      save.run(id, release, track, bpm, text(meta.title), text(meta.artist), text(meta.position));
    },
    playlists(id) { return parse(readPlaylists.get(id)?.data ?? '[]'); },
    savePlaylists(id, playlists) { writePlaylists.run(id, JSON.stringify(playlists)); },
    close() { db.close(); }
  };
}
