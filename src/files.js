// File names work like a real compiler: the program may open the question's data under any name
// and write its answers to any file name (or the screen). This module finds those names.

// the code as statements: comments gone, & continuation lines joined, lower case outside strings kept as is
export function statements(code) {
  const lines = String(code).replace(/\r/g, '').split('\n').map(l => {
    let q = null;
    for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '!') return l.slice(0, i); }
    return l;
  });
  const out = []; let cur = '';
  for (const l of lines) {
    let t = l.trim();
    if (cur && t.startsWith('&')) t = t.slice(1);
    if (t.endsWith('&')) { cur += t.slice(0, -1) + ' '; continue; }
    cur += t; if (cur.trim()) out.push(...cur.split(/;(?=(?:[^'"]|'[^']*'|"[^"]*")*$)/).map(s => s.trim()).filter(Boolean)); cur = '';
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// the argument list of name( ... ) at the start of a statement, split on top-level commas
function args(s, name) {
  const m = new RegExp('^(?:\\d+\\s+)?' + name + '\\s*\\(', 'i').exec(s); if (!m) return null;
  let d = 0, q = null, cur = '', out = [];
  for (let i = m[0].length; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(') d++;
    if (c === ')') { if (d === 0) { out.push(cur.trim()); return out; } d--; }
    if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  return out;
}
const kw = (list, key) => { const a = list.find(x => new RegExp('^' + key + '\\s*=', 'i').test(x)); return a ? a.replace(/^[^=]*=\s*/, '') : null; };
const lit = v => { const m = v && /^['"](.*)['"]$/.exec(v.trim()); return m ? m[1].trim() : null; };
const unitOf = list => (kw(list, 'unit') || kw(list, 'newunit') || (list[0] && !/=/.test(list[0]) ? list[0] : '')).trim().toLowerCase();

/** every open() with a literal file name: { name, unit, kind: 'read' | 'write' | '?' } in code order */
export function opens(code) {
  const st = statements(code), out = [];
  st.forEach((s, i) => {
    const a = args(s, 'open'); if (!a) return;
    const name = lit(kw(a, 'file')); if (!name) return;
    const unit = unitOf(a), status = (lit(kw(a, 'status')) || '').toLowerCase(), action = (lit(kw(a, 'action')) || '').toLowerCase();
    let kind = '?';
    // the next read or write on this unit (before it is opened again) says what the file is for
    for (let j = i + 1; j < st.length && unit; j++) {
      const o = args(st[j], 'open'); if (o && unitOf(o) === unit) break;
      const r = args(st[j], 'read') || args(st[j], 'write');
      if (r && unitOf(r) === unit) { kind = /^(?:\d+\s+)?read/i.test(st[j]) ? 'read' : 'write'; break; }
    }
    if (kind === '?') kind = status === 'old' || action === 'read' ? 'read' : status === 'new' || status === 'replace' || /write/.test(action) ? 'write' : '?';
    out.push({ name, unit, kind });
  });
  return out;
}

/** every file name written as file='...' (for collecting the output files after a run) */
export function fileNames(code) {
  return [...new Set(opens(code).map(o => o.name))];
}

/** does the program read a file (not only the keyboard)? */
export function readsAFile(code) { return opens(code).some(o => o.kind === 'read'); }

/**
 * The given files, plus the same data under every name the code opens for reading.
 * given: { name: content } in the question's order. Returns { files, aliases: [{ name, from }] }.
 */
export function resolveInputs(code, given) {
  const files = { ...given }, names = Object.keys(given), aliases = [];
  // a file the code only opens (nothing read or written yet) counts as input unless its name says output
  const reads = [...new Set(opens(code).filter(o => o.kind === 'read' || (o.kind === '?' && !/out|res|ans/i.test(o.name))).map(o => o.name))];
  const unused = names.filter(n => !reads.includes(n));
  let k = 0;
  for (const r of reads) {
    if (r in files || !names.length) continue;
    const from = unused.length ? unused[Math.min(k++, unused.length - 1)] : names[0];
    files[r] = given[from]; aliases.push({ name: r, from });
  }
  return { files, aliases };
}

/**
 * Which of the program's outputs answers each expected file: the same name first, then the closest
 * content, then the screen. score(mine, exp) -> lower is better, Infinity = no match.
 * Returns { [expectedName]: { name, content, renamed, screen } | null }.
 */
export function matchOutputs(expected, outputs, stdout, score) {
  const left = outputs.filter(o => o.content.trim()), res = {};
  let screen = String(stdout || '').trim() ? { name: 'the screen', content: stdout, screen: true } : null;
  const take = (e, o) => {
    if (o.screen) screen = null; else left.splice(left.indexOf(o), 1);
    res[e.name] = { ...o, renamed: !!o.screen || o.name.toLowerCase() !== e.name.toLowerCase(), screen: !!o.screen };
  };
  // 1. a file with the sheet's name that holds the right answers
  for (const e of expected) {
    const o = left.find(x => x.name.toLowerCase() === e.name.toLowerCase());
    if (o && score(o.content, e.content) < Infinity) take(e, o);
  }
  // 2. any other file, or the screen, whose content answers it best (empty files never count)
  for (const e of expected) {
    if (res[e.name]) continue;
    let best = null, bs = Infinity;
    for (const o of [...left, ...(screen ? [screen] : [])]) { const s = score(o.content, e.content); if (s < bs) { bs = s; best = o; } }
    if (best) take(e, best);
  }
  // 3. nothing matched: compare with the same-named file, else the only thing written, so the diff shows what is wrong
  for (const e of expected) {
    if (res[e.name]) continue;
    const o = left.find(x => x.name.toLowerCase() === e.name.toLowerCase()) || (expected.filter(x => !res[x.name]).length === 1 && (left.length === 1 ? left[0] : !left.length ? screen : null));
    if (o) take(e, o); else res[e.name] = null;
  }
  return res;
}
