// Output checker, the same rules as the AMTH 250 practice lab: exact, spacing, values, or another correct method.
import './accept.js';
import { matchOutputs } from './files.js';

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)([ed][-+]?\d+)?$/i;
const numEq = (a, b) => Math.abs(a - b) <= 1e-6 + 2e-4 * Math.max(Math.abs(a), Math.abs(b));
const toks = l => l.trim().split(/\s+/).filter(Boolean);
export function tokEq(a, b) {
  const x = toks(a), y = toks(b);
  if (x.length !== y.length) return false;
  return x.every((t, i) => (NUM.test(t) && NUM.test(y[i]) ? numEq(parseFloat(t.replace(/d/i, 'e')), parseFloat(y[i].replace(/d/i, 'e'))) : t.toLowerCase() === y[i].toLowerCase()));
}
// numbers in a text, skipping digits that are part of labels (x1, Pn-1, f(2) =); each keeps the precision it was printed with
const values = s => (s.replace(/[A-Za-z_]\w*\s*\(\s*[-\d.,\s]+\)(?=\s*(=|:))/g, ' ')
  .match(/(?<![\w.])[-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?(?![A-Za-z_\d(])|\b[TF]\b/g) || []).map(t => {
  if (/^[TF]$/.test(t)) return t;
  const m = t.replace(/d/i, 'e'), [mant, ex] = m.toLowerCase().split('e'), dec = mant.includes('.') ? mant.split('.')[1].length : 0;
  const v = parseFloat(m); return dec >= 2 ? Object.assign(new Number(v), { tol: 0.51 * 10 ** (-dec + (ex ? +ex : 0)) }) : v;
});
// a printed value equals the expected one within normal rounding, or within the precision the student printed
const valEq = (want, got) => numEq(+want, +got) || (got && got.tol != null && Math.abs(+want - +got) <= got.tol);

function cmpFile(mine, exp, manual) {
  const a = mine.replace(/\s+$/, '').split('\n').map(l => l.trimEnd()), e = exp.replace(/\s+$/, '').split('\n').map(l => l.trimEnd());
  if (manual) return values(mine).length >= values(exp).length ? 'manual' : 'fail';
  if (a.length === e.length && a.every((l, i) => l === e[i])) return 'exact';
  const af = a.filter(l => l.trim()), ef = e.filter(l => l.trim());
  if (af.length === ef.length && af.every((l, i) => tokEq(l, ef[i]))) return 'format';
  const pool = values(mine);
  for (const v of values(exp)) {
    const i = pool.findIndex(w => (typeof v === 'string' || typeof w === 'string' ? v === w : valEq(v, w)));
    if (i < 0) return 'fail';
    pool.splice(i, 1);
  }
  return values(exp).length ? 'values' : 'fail';
}

function checkSorted(s, p) {
  const v = values(s), n = 50, k = parseInt(p.inputs[0].content, 10);
  for (let i = 0; i + 2 * n <= v.length; i++) {
    const a = v.slice(i, i + n);
    if (!a.every(x => Number.isInteger(x) && x >= 1 && x <= 500)) continue;
    const b = a.slice().sort((x, y) => x - y);
    let inv = 0; for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) if (a[x] > a[y]) inv++;
    for (let j = i + n; j + n <= v.length; j++) if (b.every((x, t) => x === v[j + t])) {
      const rest = v.slice(j + n);
      if (inv > 0 && rest.includes(1225) && rest.includes(inv) && rest.includes(b[k - 1])) return 'manual';
    }
  }
  return 'fail';
}

/** evaluate(problem, info, result) -> { pass, level, title, summary, details: [{name, mineName, exp, mine, manual}] } */
export function evaluate(p, info, res) {
  info = info || {};
  if (!res.ok) return { pass: false, level: 'compile', title: 'Not built', summary: 'Fix the build errors first. They are marked in the editor.', details: [] };
  if (res.timedOut) return { pass: false, level: 'runtime', title: 'Time limit', summary: 'The program did not finish in 20 seconds. A loop never reaches its exit condition.', details: [] };
  const manual = !!(info.manual || info.random), details = []; let worst = 'exact';
  const rank = { exact: 0, manual: 0, format: 1, values: 2, other: 2, fail: 3 };
  const level = (mine, exp) => {
    let lv = info.random ? checkSorted(mine, p) : cmpFile(mine, exp, manual);
    const acc = globalThis.acceptOther ? globalThis.acceptOther(p.id, mine) : null;
    if (lv === 'fail' && acc) lv = 'other'; else if (lv === 'values' && acc === false) lv = 'fail';
    return lv;
  };
  // any file name works (and the screen, when no file was written): match each expected file to the closest output
  const got = matchOutputs(p.expected, res.outputs, res.stdout, (mine, exp) => { const r = rank[level(mine, exp)]; return r === 3 ? Infinity : r; });
  const notes = [];
  for (const e of p.expected) {
    const o = got[e.name];
    if (!o) { details.push({ name: e.name, exp: e.content, mine: null }); worst = 'fail'; continue; }
    const lv = level(o.content, e.content);
    details.push({ name: e.name, mineName: o.name, exp: e.content, mine: o.content, manual: manual || lv === 'other' });
    if (o.renamed) notes.push(o.screen ? `you printed ${e.name} on the screen` : `you wrote ${e.name} as ${o.name}`);
    if (rank[lv] > rank[worst]) worst = lv;
  }
  const rt = res.code !== 0 ? ' The program also stopped with a runtime error.' : '';
  if (details.some(d => d.mine == null)) return { pass: false, level: 'fail', title: 'Answer missing', details, summary: 'Could not find ' + details.filter(d => d.mine == null).map(d => d.name).join(', ') + ' in what your program wrote. It wrote: ' + (res.outputs.map(o => o.name).join(', ') || (res.stdout.trim() ? 'only the screen' : 'nothing')) + '.' + rt };
  if (worst === 'fail') return { pass: false, level: 'fail', title: 'Wrong output', details, summary: 'The marked lines differ from the expected result.' + rt };
  const note = notes.length ? ' Fine here (' + notes.join('; ') + '). In the exam, use the file name the question gives.' : '';
  const S = {
    exact: 'Your output matches the expected output exactly.',
    format: 'Every value matches; only the spacing differs.',
    values: 'All expected values are there; your labels or layout differ.',
    other: 'Your answers are right. Your method or layout differs from the sample, and that is fine.',
    manual: info.random ? 'Your list is sorted correctly, and the comparisons, swaps and k-th smallest are right.' : 'All files exist with the right layout (random numbers are not compared).',
  };
  return { pass: true, level: worst, title: 'Pass', details, summary: S[worst] + note };
}
