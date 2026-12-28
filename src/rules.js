// Extra checks after the output matches: does the code do what the question asks?
// 1. rules: parts the question names (a subroutine, recursion, a loop, the midpoint ...)
// 2. typed answers: the code prints the sheet's answers instead of computing them
// 3. hidden test: the same code on a second, secret input must give the right answers too

const LOOP = [/\bdo\b/i, 'The question needs a loop (do ... end do) that computes the steps; none was found.'];
const SUB = [/\bsubroutine\b/i, 'The question asks for a subroutine; write one and call it.'];
const FUNC = [/\bfunction\b/i, 'The question asks for a function; write one and use it.'];
const REC = [/\brecursive\b/i, 'The question asks for recursion: declare the function or subroutine as recursive and let it call itself.'];
const FILE = 'The question says to read the data from the input file; open it and read from it instead of typing the data in the code.';

export const RULES = {
  a1q4: [SUB, LOOP], a1q5: [FUNC], a1q6: [REC],
  a2q1: [LOOP, [/\(\s*[\w.]+\s*\+\s*[\w.]+\s*\)\s*\/\s*2/i, 'Bisection takes the midpoint p = (a + b)/2 at every step; that line was not found.']],
  a2q2: [LOOP], a2q3: [LOOP], a2q4: [LOOP], a2q5: [LOOP],
  a3q1: [LOOP], a3q2: [LOOP], a3q3: [LOOP], a3q4: [LOOP],
  a4q4: [SUB], a4q5: [REC], a4q6: [LOOP], a4q7: [REC], a4q8: [REC], a4q9: [REC], a4q10: [LOOP], a4q11: [REC],
  a5q1: [FUNC], a5q2: [LOOP], a5q3: [LOOP], a5q4: [LOOP], a5q5: [LOOP],
  a6q1: [LOOP], a6q2: [LOOP], a6q3: [LOOP], a6q4: [LOOP],
  a7q1: [LOOP], a7q2: [LOOP], a7q3: [LOOP], a7q4: [LOOP], a7q5: [LOOP], a7q6: [LOOP],
};
export const NEEDS_FILE = new Set(['a1q1', 'a1q5', 'a6q2', 'a6q3', 'a6q4', 'a7q1']);

// code without comments (keeps strings)
export function stripComments(code) {
  return code.split('\n').map(l => { let q = null; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '!') return l.slice(0, i); } return l; }).join('\n');
}

// numbers with the precision they were written with
const NUM = /(?<![\w.])[-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?(?![\w(])/g;
export function nums(s) {
  return (s.match(NUM) || []).map(t => {
    const m = t.replace(/d/i, 'e'), [mant, ex] = m.toLowerCase().split('e'), dec = mant.includes('.') ? mant.split('.')[1].length : 0;
    return { v: parseFloat(m), tol: 0.5 * 10 ** (-(dec) + (ex ? parseInt(ex) : 0)) * 1.001 + 1e-9, dec, int: !mant.includes('.') };
  }).filter(x => isFinite(x.v));
}
const near = (a, b) => Math.abs(a.v - b) <= a.tol + 1e-7 * Math.abs(b);

// answers that look typed in: precise numbers from the expected output written as literals in the code
function typedAnswers(code, p, info, solution) {
  const known = new Set();
  const addKnown = s => nums(s).forEach(x => known.add(x.v));
  p.inputs.forEach(f => addKnown(f.content)); addKnown(String(info.h || '')); addKnown(solution || '');
  const answers = p.expected.flatMap(e => nums(e.content)).filter(x => (x.dec >= 3 || (x.int && Math.abs(x.v) >= 1000)) && ![...known].some(k => Math.abs(k - x.v) <= 1e-9 * Math.max(1, Math.abs(x.v))));
  if (!answers.length) return 0;
  const lits = nums(stripComments(code)).filter(x => x.dec >= 2 || (x.int && Math.abs(x.v) >= 1000));
  const hit = new Set();
  for (const l of lits) { const a = answers.find(a => near(l, a.v) && (l.dec >= 2 || l.v === a.v)); if (a) hit.add(a.v); }
  return hit.size;
}

/** problems with the code itself; [] when fine */
export function codeIssues(id, code, p, info) {
  const c = stripComments(code), out = [];
  for (const [re, msg] of RULES[id] || []) if (!re.test(c)) out.push(msg);
  if (NEEDS_FILE.has(id) && !readsFile(code, p)) out.push(FILE);
  if (typedAnswers(code, p, info || {}, p.solution) >= 2) out.push('The code writes the answers as typed numbers instead of computing them. Let the program calculate every value.');
  return out;
}

/** does the code open and read one of the question's input files? */
export function readsFile(code, p) {
  const c = stripComments(code).toLowerCase();
  return p.inputs.some(f => c.includes(f.name.toLowerCase())) && /\bread\s*\(\s*(?!\*)/.test(c);
}

/** compare the student's run on the secret input with the sheet solution's run on it */
export function hiddenOk(p, mineOrig, mineVar, hid) {
  const text = (outs, name) => { const o = outs.find(x => x.name.toLowerCase() === name.toLowerCase()); return o ? o.content : ''; };
  const pool = (refText, inputs) => [...nums(refText), ...Object.values(inputs).flatMap(nums)].map(x => x.v).concat(Array.from({ length: 101 }, (_, i) => i));
  let changed = false, bad = 0, total = 0, base = 0;
  for (const e of p.expected) {
    const a = text(mineOrig, e.name), b = text(mineVar, e.name);
    if (a !== b) changed = true;
    const poolVar = pool(hid.out[e.name] || '', hid.files), poolOrig = pool(e.content, Object.fromEntries(p.inputs.map(f => [f.name, f.content])));
    const nb = nums(b), na = nums(a);
    total += nb.length;
    bad += nb.filter(x => !poolVar.some(r => near(x, r))).length;
    base += na.filter(x => !poolOrig.some(r => near(x, r))).length;
  }
  if (!changed) return { ok: false, why: 'Your output did not change at all when the input file changed. The answers must come from the data you read, not from numbers typed in the code.' };
  if (bad > base + Math.max(2, Math.ceil(total * 0.1))) return { ok: false, why: 'With different data in the input file, ' + (bad - base) + ' of your numbers are wrong. The code works only for the sheet\'s data: check that every value is computed from what you read.' };
  return { ok: true };
}
