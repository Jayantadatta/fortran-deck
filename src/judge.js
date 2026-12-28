// Output checker, the same rules as the AMTH 250 practice lab: exact, spacing, values, or another correct method.
import './accept.js';

const NUM = /^[-+]?(\d+\.?\d*|\.\d+)([ed][-+]?\d+)?$/i;
const numEq = (a, b) => Math.abs(a - b) <= 1e-6 + 2e-4 * Math.max(Math.abs(a), Math.abs(b));
const toks = l => l.trim().split(/\s+/).filter(Boolean);
export function tokEq(a, b) {
  const x = toks(a), y = toks(b);
  if (x.length !== y.length) return false;
  return x.every((t, i) => (NUM.test(t) && NUM.test(y[i]) ? numEq(parseFloat(t.replace(/d/i, 'e')), parseFloat(y[i].replace(/d/i, 'e'))) : t.toLowerCase() === y[i].toLowerCase()));
}
const values = s => (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?|\b[TF]\b/g) || []).map(t => (/^[TF]$/.test(t) ? t : parseFloat(t.replace(/d/i, 'e'))));

function cmpFile(mine, exp, manual) {
  const a = mine.replace(/\s+$/, '').split('\n').map(l => l.trimEnd()), e = exp.replace(/\s+$/, '').split('\n').map(l => l.trimEnd());
  if (manual) return a.filter(l => l.trim()).length === e.filter(l => l.trim()).length && values(mine).length === values(exp).length ? 'manual' : 'fail';
  if (a.length === e.length && a.every((l, i) => l === e[i])) return 'exact';
  const af = a.filter(l => l.trim()), ef = e.filter(l => l.trim());
  if (af.length === ef.length && af.every((l, i) => tokEq(l, ef[i]))) return 'format';
  const pool = values(mine);
  for (const v of values(exp)) {
    const i = pool.findIndex(w => (typeof v === 'string' || typeof w === 'string' ? v === w : numEq(v, w)));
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
  const outs = {}; for (const o of res.outputs) outs[o.name.toLowerCase()] = o;
  const manual = !!(info.manual || info.random), details = []; let worst = 'exact', nameErr = false;
  const rank = { exact: 0, manual: 0, format: 1, values: 2, other: 2, fail: 3 };
  for (const e of p.expected) {
    let o = outs[e.name.toLowerCase()], mineName = e.name;
    if (!o && p.expected.length === 1 && res.outputs.length === 1) { o = res.outputs[0]; mineName = o.name; nameErr = true; }
    if (!o) { details.push({ name: e.name, exp: e.content, mine: null }); worst = 'fail'; nameErr = nameErr || 'missing'; continue; }
    let lv = info.random ? checkSorted(o.content, p) : cmpFile(o.content, e.content, manual);
    const acc = globalThis.acceptOther ? globalThis.acceptOther(p.id, o.content) : null;
    if (lv === 'fail' && acc) lv = 'other';
    else if (lv === 'values' && acc === false) lv = 'fail';
    details.push({ name: e.name, mineName, exp: e.content, mine: o.content, manual: manual || lv === 'other' });
    if (rank[lv] > rank[worst]) worst = lv;
  }
  const rt = res.code !== 0 ? ' The program also stopped with a runtime error.' : '';
  if (nameErr === 'missing') return { pass: false, level: 'fail', title: 'Output file missing', details, summary: 'Expected ' + p.expected.map(e => e.name).join(', ') + '. Your program wrote: ' + (res.outputs.map(o => o.name).join(', ') || 'nothing') + '.' + rt };
  if (worst === 'fail') return { pass: false, level: 'fail', title: 'Wrong output', details, summary: 'The marked lines differ from the expected result.' + rt };
  if (nameErr) return { pass: false, level: 'name', title: 'Right values, wrong file name', details, summary: 'The sheet requires ' + p.expected[0].name + ' but you wrote ' + details[0].mineName + '.' };
  const S = {
    exact: 'Your output matches the expected output exactly.',
    format: 'Every value matches; only the spacing differs.',
    values: 'All expected values are there; your labels or layout differ.',
    other: 'Your answers are right. Your method or layout differs from the sample, and that is fine.',
    manual: info.random ? 'Your list is sorted correctly, and the comparisons, swaps and k-th smallest are right.' : 'All files exist with the right layout (random numbers are not compared).',
  };
  return { pass: true, level: worst, title: 'Pass', details, summary: S[worst] };
}
