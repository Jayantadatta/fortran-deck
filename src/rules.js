import { readsAFile, matchOutputs } from './files.js';
// Extra checks after the output matches: does the code do what the question asks?
// 1. rules: parts the question names (a subroutine, a function, recursion)
// 2. typed answers: the code prints the sheet's answers instead of computing them
// 3. hidden test: the same code on a second, secret input must give the right answers too

const SUB = [/\bsubroutine\b/i, 'The question asks for a subroutine; write one and call it.'];
const FUNC = [/\bfunction\b/i, 'The question asks for a function; write one and use it.'];
const REC = [/\brecursive\b/i, 'The question asks for recursion: declare the function or subroutine as recursive and let it call itself.'];
const FILE = 'The question says to read the data from the input file; open it and read from it instead of typing the data in the code.';

// only what the question names outright: a subroutine, a function, recursion. How the loop or the
// formula is written is the student's choice; wrong numbers are caught by the output and the secret input.
export const RULES = {
  a1q4: [SUB], a1q5: [FUNC], a1q6: [REC],
  // bisection halves the interval: (a+b)/2, 0.5*(a+b), a+(b-a)/2 ... any form is fine
  a2q1: [[/\/\s*2(?:\.0*)?(?:[de]0)?(?![\d.])|(?<![\w.])0?\.5(?:[de]0)?\s*\*|\*\s*0?\.5(?:[de]0)?(?![\d])/i, 'Bisection takes the midpoint of [a, b] at every step (for example p = (a + b)/2); no halving was found.']],
  a4q4: [SUB], a4q5: [REC], a4q7: [REC], a4q8: [REC], a4q9: [REC], a4q11: [REC],
  a5q1: [FUNC],
};
// only questions whose own text says to read the data from a file; elsewhere the data may be typed into the code
export const NEEDS_FILE = new Set(['a1q1']);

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
  const sig = x => String(Math.abs(x.v)).replace('.', '').replace(/^0+/, '').replace(/e.*$/i, '').length;
  const lits = nums(stripComments(code)).filter(x => (x.dec >= 2 && sig(x) >= 4) || (x.int && Math.abs(x.v) >= 1000));
  const hit = new Set();
  for (const l of lits) { const a = answers.find(a => near(l, a.v) && (l.dec >= 2 || l.v === a.v)); if (a) hit.add(a.v); }
  return hit.size;
}

/** problems with the code itself; [] when fine */
export function codeIssues(id, code, p, info) {
  const c = stripComments(code), out = [];
  for (const [re, msg] of RULES[id] || []) if (!re.test(c)) out.push(msg);
  if (NEEDS_FILE.has(id) && !readsFile(code)) out.push(FILE);
  if (typedAnswers(code, p, info || {}, p.solution) >= 2) out.push('The code writes the answers as typed numbers instead of computing them. Let the program calculate every value.');
  return out;
}

/** does the code open a file and read from it (under any name)? */
export function readsFile(code) { return readsAFile(code); }

/** compare the student's run on the secret input with the sheet solution's run on it.
 *  mineOrig / mineVar: { outputs, stdout } of the two runs. */
export function hiddenOk(p, mineOrig, mineVar, hid) {
  const score = (m, e) => { const a = nums(e).filter(x => x.dec >= 2), b = nums(m); return a.length ? a.filter(x => !b.some(y => near(y, x.v) || near(x, y.v))).length : 0; };
  const pick = (run, exp) => { const g = matchOutputs(exp, run.outputs, run.stdout, score); return name => (g[name] ? g[name].content : ''); };
  const expOrig = p.expected, expVar = p.expected.map(e => ({ name: e.name, content: hid.out[e.name] || '' }));
  const a = pick(mineOrig, expOrig), b = pick(mineVar, expVar);
  // share of the reference answers (numbers printed with decimals) the student's output contains
  const found = (mine, ref) => { const want = nums(ref).filter(x => x.dec >= 2), got = nums(mine); return want.length ? want.filter(w => got.some(g => near(g, w.v) || near(w, g.v))).length / want.length : 1; };
  let changed = false, fo = 0, fv = 0;
  for (const e of p.expected) {
    if (a(e.name) !== b(e.name)) changed = true;
    fo += found(a(e.name), e.content); fv += found(b(e.name), hid.out[e.name] || '');
  }
  fo /= p.expected.length; fv /= p.expected.length;
  if (!changed) return { ok: false, why: 'Your output did not change at all when the input data changed. The answers must come from the data you read, not from numbers typed in the code.' };
  if (fv < fo - 0.2) return { ok: false, why: 'With different data, about ' + Math.round((fo - fv) * 100) + '% of the answers are wrong. The code works only for the sheet\'s data: check that every value is computed from what you read.' };
  return { ok: true };
}
