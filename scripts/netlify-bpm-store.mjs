// A document per release makes opening a tracklist a single strongly consistent read.
export function netlifyBpmStore(store) {
  const key = (id, release) => `accounts/${id}/releases/${release}`;
  return {
    ensureAccount(id, username) {
      return store.setJSON(`accounts/${id}/profile`, { username });
    },
    async list(id, release) {
      return await store.get(key(id, release), { type: 'json' }) ?? {};
    },
    async save(id, release, track, bpm) {
      const path = key(id, release);
      for (let attempt = 0; attempt < 5; attempt++) {
        const current = await store.getWithMetadata(path, { type: 'json' });
        const notes = Object.assign(Object.create(null), current?.data);
        if (bpm === null) delete notes[track];
        else notes[track] = bpm;
        const condition = current ? { onlyIfMatch: current.etag } : { onlyIfNew: true };
        const result = await store.setJSON(path, notes, condition);
        if (result.modified) return;
      }
      throw new Error('Concurrent edits');
    }
  };
}
