// Everything is kept in this browser (localStorage). Backup = one JSON file with every deck: key.
const P = 'deck:';
export const get = (k, d) => { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
export const set = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch { return false; } };
export const del = k => localStorage.removeItem(P + k);

export const progress = () => get('progress', {});
export function mark(id, pass) {
  const p = progress(), o = p[id] || { tries: 0 };
  o.tries++; o.last = Date.now();
  if (pass) o.pass = true;
  p[id] = o; set('progress', p);
}

const MAX = 60;
export const saves = id => get('saves:' + id, []);
export function addSave(id, s) {
  const list = saves(id);
  list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), ...s });
  while (list.length > MAX) {
    let i = list.map(x => !!x.auto).lastIndexOf(true);
    if (i < 0) i = list.length - 1;
    list.splice(i, 1);
  }
  set('saves:' + id, list);
  return list;
}
export function editSave(id, sid, fn) {
  const list = saves(id), i = list.findIndex(x => x.id === sid);
  if (i < 0) return list;
  const r = fn(list[i]);
  if (r === null) list.splice(i, 1); else list[i] = r;
  set('saves:' + id, list);
  return list;
}

export function backup() {
  const all = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(P)) all[k] = localStorage.getItem(k); }
  const blob = new Blob([JSON.stringify({ app: 'fortran-deck', v: 1, at: new Date().toISOString(), data: all }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'fortran-deck-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function restore(file) {
  const j = JSON.parse(await file.text());
  if (j.app !== 'fortran-deck' || !j.data) throw new Error('This is not a Fortran Deck backup file.');
  let n = 0;
  for (const [k, v] of Object.entries(j.data)) if (k.startsWith(P)) { localStorage.setItem(k, v); n++; }
  return n;
}
