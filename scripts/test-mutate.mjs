// Stress test: rewrite every sheet solution in 5 different but correct styles; Check must still pass.
// node scripts/test-mutate.mjs [id-filter]
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
const { run } = await import('../src/compiler.js');
const { evaluate } = await import('../src/judge.js');
const { codeIssues, readsFile, hiddenOk } = await import('../src/rules.js');
const { resolveInputs, opens } = await import('../src/files.js');
const content = JSON.parse(readFileSync(new URL('../src/content.json', import.meta.url), 'utf8'));
const HIDDEN = JSON.parse(readFileSync(new URL('../src/hidden.json', import.meta.url), 'utf8'));
const Q = content.questions;
const only = process.argv[2];

async function check(p, code) {
  const id = p.id;
  const sheet = Object.fromEntries(p.inputs.map(f => [f.name, f.content]));
  const { files } = resolveInputs(code, sheet);
  const res = await run({ name: p.source, source: code, files, stdin: '', expected: p.expected.map(e => e.name) });
  let v = evaluate(p, Q[id], res);
  if (!v.pass) return v.title + ': ' + v.summary + (res.stderr ? ' | ' + res.stderr.slice(0, 160) : '') + (!res.ok ? ' | ' + (res.log || '').slice(0, 160) : '');
  const issues = codeIssues(id, code, p, Q[id]);
  if (issues.length) return 'rules: ' + issues.join(' ');
  const hid = HIDDEN[id];
  if (hid && readsFile(code)) {
    const { files: f2 } = resolveInputs(code, { ...sheet, ...hid.files });
    const r2 = await run({ name: p.source, source: code, files: f2, stdin: '', expected: p.expected.map(e => e.name) });
    if (r2.code !== 0) return 'hidden crash: ' + r2.stderr.slice(0, 160);
    const h = hiddenOk(p, res, r2, hid);
    if (!h.ok) return 'hidden: ' + h.why;
  }
  return null;
}

// apply f to code outside string literals
const outside = (code, f) => code.split(/('[^'\n]*'|"[^"\n]*")/).map((s, i) => i % 2 ? s : f(s)).join('');

const M = {
  rename(code, p) {
    let i = 0, o = 0;
    const ins = new Set(p.inputs.map(f => f.name)), map = {};
    return code.replace(/file\s*=\s*(['"])([^'"]+)\1/gi, (m, q, n) => {
      if (!map[n]) map[n] = ins.has(n) ? `my_data${++i}.txt` : `answer${++o}.dat`;
      return `file='${map[n]}'`;
    });
  },
  screen(code, p) {
    if (p.expected.length !== 1) return null;
    const out = opens(code).find(f => f.name === p.expected[0].name);
    if (!out) return null;
    const u = out.unit;
    return code.split('\n').filter(l => !new RegExp(`^\\s*(open|close)\\s*\\(\\s*(unit\\s*=\\s*)?${u}\\b`, 'i').test(l))
      .join('\n').replace(new RegExp(`write\\s*\\(\\s*(unit\\s*=\\s*)?${u}\\s*,`, 'gi'), 'write(*,');
  },
  listdirected(code) {
    return code.split('\n').map(l => /advance/i.test(l) ? l
      : l.replace(/write\s*\(\s*([\w*]+)\s*,\s*(fmt\s*=\s*)?('\([^']*\)'|"\([^"]*\)")\s*\)/i, 'write($1,*)')).join('\n');
  },
  capsflat(code) {
    return code.split('\n').map(l => outside(l.replace(/^\s+/, ''), s => s.toUpperCase())).join('\n\n! a comment\n');
  },
  oldstyle(code) {
    return code.split('\n').map(l => outside(l, s => s
      .replace(/real\(8\)/gi, 'double precision')
      .replace(/==/g, ' .eq. ').replace(/\/=/g, ' .ne. ').replace(/<=/g, ' .le. ').replace(/>=/g, ' .ge. ')
      .replace(/(?<![=<>])<(?![=])/g, ' .lt. ').replace(/(?<![=<>-])>(?![=])/g, ' .gt. '))).join('\n');
  },
};

const jobs = [];
for (const p of content.problems) {
  if (only && !p.id.startsWith(only)) continue;
  for (const [m, f] of Object.entries(M)) {
    const code = f(p.solution, p);
    if (code && code !== p.solution) jobs.push({ p, m, code });
  }
}
let fails = 0, n = 0;
const worker = async () => {
  while (jobs.length) {
    const { p, m, code } = jobs.shift();
    let r;
    try { r = await check(p, code); } catch (e) { r = 'error: ' + e.message; }
    n++;
    if (r) { fails++; console.log(`FAIL ${p.id} ${m}: ${r}`); }
  }
};
await Promise.all(Array.from({ length: +(process.env.W || 2) }, worker));
console.log(fails ? `${fails} of ${n} failed` : `all ${n} passed`);
process.exit(fails ? 1 : 0);
