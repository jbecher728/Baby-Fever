// Local-only data store. Everything lives on this device; sync.js merges with another device directly.
//
// Every saved thing is a record: { c: collection, id, u: updatedAt(ms), dv: deviceId, del?: true, v: data }
// Merging is per record, newest edit wins (ties broken by device id), deletions are kept as
// tombstones so a delete on one phone also deletes on the other.

import { uid, deviceId, getPrefs } from './util.js';

const KEY = 'bf.records.v1';
let recs = new Map(); // key "c/id" -> record
const listeners = new Set();
let saveTimer = null;

function load() {
  try {
    const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
    recs = new Map(arr.map((r) => [`${r.c}/${r.id}`, r]));
  } catch (e) {
    console.error('Could not read saved data', e);
    recs = new Map();
  }
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 150);
}
function saveNow() {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(KEY, JSON.stringify([...recs.values()]));
  } catch (e) {
    console.error(e);
    document.dispatchEvent(new CustomEvent('bf:storage-full'));
  }
}
function emit(cols) {
  for (const fn of listeners) fn(cols);
}
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveNow());

load();

export const store = {
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  all(c) {
    const out = [];
    for (const r of recs.values()) if (r.c === c && !r.del) out.push({ ...r.v, id: r.id, _u: r.u });
    return out;
  },
  get(c, id) {
    const r = recs.get(`${c}/${id}`);
    return r && !r.del ? { ...r.v, id: r.id, _u: r.u } : null;
  },
  put(c, data) {
    const id = data.id || uid();
    const v = { ...data };
    delete v.id; delete v._u;
    const prev = recs.get(`${c}/${id}`);
    if (!v.by) v.by = prev?.v?.by || getPrefs().role || '';
    recs.set(`${c}/${id}`, { c, id, u: Date.now(), dv: deviceId(), v });
    persist();
    emit([c]);
    return id;
  },
  remove(c, id) {
    recs.set(`${c}/${id}`, { c, id, u: Date.now(), dv: deviceId(), del: true, v: {} });
    persist();
    emit([c]);
  },

  // Shared single settings document (due date, birth date, baby's name...)
  family() { return store.get('family', 'main') || {}; },
  setFamily(patch) { store.put('family', { ...store.family(), ...patch, id: 'main' }); },

  // ---- sync / backup ----
  snapshot(since = 0) {
    return [...recs.values()].filter((r) => r.u > since);
  },
  merge(incoming) {
    let added = 0, updated = 0;
    const cols = new Set();
    for (const r of incoming || []) {
      if (!r || typeof r.c !== 'string' || typeof r.id !== 'string' || typeof r.u !== 'number') continue;
      if (!/^[a-z]{1,20}$/.test(r.c) || r.id.length > 80) continue;
      const key = `${r.c}/${r.id}`;
      const cur = recs.get(key);
      const newer = !cur || r.u > cur.u || (r.u === cur.u && String(r.dv) > String(cur.dv));
      if (!newer) continue;
      recs.set(key, { c: r.c, id: r.id, u: r.u, dv: String(r.dv || ''), ...(r.del ? { del: true } : {}), v: r.del ? {} : (r.v && typeof r.v === 'object' ? r.v : {}) });
      cur ? updated++ : added++;
      cols.add(r.c);
    }
    if (cols.size) { saveNow(); emit([...cols]); }
    return { added, updated };
  },
  count() { let n = 0; for (const r of recs.values()) if (!r.del) n++; return n; },
  wipe() {
    recs = new Map();
    saveNow();
    emit(['*']);
  },
};
