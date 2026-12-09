// A document per release makes opening a tracklist a single strongly consistent read.
const MAX_ATTEMPTS = 5;

async function listKeys(store, prefix) {
  if (typeof store.list !== 'function') return [];
  let pending = store.list({ prefix, paginate: true });
  if (pending && typeof pending.then === 'function') pending = await pending;
  const keys = [];
  if (pending && typeof pending[Symbol.asyncIterator] === 'function') {
    for await (const page of pending) {
      for (const blob of page?.blobs ?? []) if (blob?.key) keys.push(blob.key);
    }
    return keys;
  }
  for (const blob of pending?.blobs ?? []) if (blob?.key) keys.push(blob.key);
  return keys;
}

const text = value => typeof value === 'string' ? value.slice(0, 256) : '';

export function netlifyBpmStore(store) {
  const key = (id, release) => `accounts/${id}/releases/${release}`;
  const metaKey = (id, release) => `accounts/${id}/release-meta/${release}`;
  const playlistKey = id => `accounts/${id}/playlists`;

  async function updateJSON(path, change) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const current = await store.getWithMetadata(path, { type: 'json' });
      const next = change(current?.data);
      if (next === null) return;
      const condition = current ? { onlyIfMatch: current.etag } : { onlyIfNew: true };
      const result = await store.setJSON(path, next, condition);
      if (result.modified) return;
    }
    throw new Error('Concurrent edits');
  }

  return {
    ensureAccount(id, username) {
      return store.setJSON(`accounts/${id}/profile`, { username });
    },
    async list(id, release) {
      return await store.get(key(id, release), { type: 'json' }) ?? {};
    },
    async entries(id) {
      const prefix = `accounts/${id}/releases/`;
      const keys = await listKeys(store, prefix);
      const rows = [];
      for (const path of keys) {
        const release = path.slice(prefix.length);
        if (!/^[1-9][0-9]{0,11}$/.test(release)) continue;
        const notes = await store.get(path, { type: 'json' }) ?? {};
        const meta = await store.get(metaKey(id, release), { type: 'json' }) ?? {};
        for (const [track, bpm] of Object.entries(notes)) {
          if (typeof bpm !== 'number' || !Number.isFinite(bpm)) continue;
          const extra = meta?.[track] ?? {};
          rows.push({ release, track, bpm, title: text(extra.title), artist: text(extra.artist), position: text(extra.position) });
        }
      }
      return rows;
    },
    async save(id, release, track, bpm, extra = {}) {
      const path = key(id, release);
      await updateJSON(path, current => {
        const notes = Object.assign(Object.create(null), current);
        if (bpm === null) delete notes[track];
        else notes[track] = bpm;
        return notes;
      });
      if (bpm !== null && (extra.title || extra.artist || extra.position)) {
        await updateJSON(metaKey(id, release), current => {
          const meta = Object.assign(Object.create(null), current);
          meta[track] = { title: text(extra.title), artist: text(extra.artist), position: text(extra.position) };
          return meta;
        });
      }
    },
    async playlists(id) {
      const data = await store.get(playlistKey(id), { type: 'json' });
      return Array.isArray(data) ? data : [];
    },
    async savePlaylists(id, playlists) {
      await updateJSON(playlistKey(id), () => playlists);
    }
  };
}
