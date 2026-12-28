// Copies the questions, solutions, explanations and checker from the fortran_ass repo into src/.
// Run after the assignments change: npm run sync   (SRC can point elsewhere: SRC=path npm run sync)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const SRC = process.env.SRC || path.resolve(here, '../../Assignments/fortran_ass');
const PUB = path.join(SRC, 'practice/public');

const problems = [];
for (const ad of fs.readdirSync(SRC)) {
  const am = /^Assignment-(\d+)$/.exec(ad); if (!am) continue;
  for (const qd of fs.readdirSync(path.join(SRC, ad))) {
    const qm = /^Question-(\d+)$/.exec(qd); if (!qm) continue;
    const dir = path.join(SRC, ad, qd);
    const p = { id: `a${am[1]}q${qm[1]}`, a: +am[1], q: +qm[1], source: '', solution: '', inputs: [], expected: [] };
    for (const f of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, f); if (!fs.statSync(full).isFile()) continue;
      const text = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
      if (/\.f90$/i.test(f)) { p.source = f; p.solution = text; }
      else if (/^in/i.test(f)) p.inputs.push({ name: f, content: text });
      else if (/\.txt$/i.test(f)) p.expected.push({ name: f, content: text });
    }
    if (p.source) problems.push(p);
  }
}
problems.sort((x, y) => x.a - y.a || x.q - y.q);

const ctx = { window: {} };
vm.createContext(ctx);
const files = fs.readdirSync(PUB).filter(f => f === 'data.js' || /^explain-a\d+\.js$/.test(f)).sort();
for (const f of files) vm.runInContext(fs.readFileSync(path.join(PUB, f), 'utf8'), ctx);
const w = ctx.window;
const content = { problems, questions: w.QUESTIONS || {}, explain: w.EXPLAIN || {}, cheatsheet: w.CHEATSHEET || '' };
fs.writeFileSync(path.join(here, '../src/content.json'), JSON.stringify(content));
fs.copyFileSync(path.join(PUB, 'accept.js'), path.join(here, '../src/accept.js'));
console.log(`${problems.length} problems, ${Object.keys(content.explain).length} explanations synced from ${SRC}`);
