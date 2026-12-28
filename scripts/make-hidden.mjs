// Builds src/hidden.json: a second, secret input for each question that reads a file,
// and the sheet solution's output on it. Check runs the student's code on it too.
// Run: node scripts/make-hidden.mjs   (needs internet: uses Compiler Explorer)
import { readFileSync, writeFileSync } from 'node:fs';
globalThis.window = globalThis;
const { run } = await import('../src/compiler.js');
const content = JSON.parse(readFileSync(new URL('../src/content.json', import.meta.url), 'utf8'));
const P = Object.fromEntries(content.problems.map(p => [p.id, p]));
const lines = s => s.replace(/\r/g, '').replace(/\n+$/, '').split('\n');
const edit = (id, f) => f(P[id].inputs[0].content);
const lastCol = (s, vals) => { let k = 0; return lines(s).map(l => { const t = l.trim().split(/\s+/); if (t.length > 2 && k < vals.length) t[t.length - 1] = vals[k++]; return t.join(' '); }).join('\n') + '\n'; };

const V = {
  a1q1: '5 2 9 1\n3 8 4 6\n7 1 2 8\n6 3 9 4\n',
  a1q4: '12\n',
  a1q5: '10\n42 8 15 1 3 9 30 11 105 6\n',
  a1q6: '84 36\n5\n15 25 35 45 60\n',
  a3q1: '6 2012\n2000 48.1\n2005 57.3\n2010 70.2\n2015 88.4\n2020 110.9\n2025 140.6\n',
  a3q2: '5 2.5\n1 105200\n2 110900\n3 116800\n4 123100\n5 129700\n',
  a3q3: '5 2.0\n0.0 117.80\n1.0 118.10\n2.5 118.70\n4.0 119.05\n6.0 119.90\n',
  a3q4: '0.75\n',
  a4q5: '8 3.0 0.02\n', a4q6: '12\n', a4q7: '8\n', a4q8: '2000.0 0.25 10.0 15\n', a4q9: '12.0 15\n', a4q10: '1 5 30\n', a4q11: '2 3 6\n',
  a5q1: '1.5\n0.2\n0.4\n', a5q2: '3.0\n0.5\n4\n',
  a5q3: edit('a5q3', s => lines(s).map((l, i) => { const t = l.trim().split(/\s+/); if (i && t.length === 2) t[1] = (parseFloat(t[1]) * 1.15).toFixed(2); return t.join(' '); }).join('\n') + '\n'),
  a5q4: '0.0\n2.0\n24\n', a5q5: '0.0\n0.5235987755982988\n0.000005\n',
  a6q2: edit('a6q2', s => { const L = lines(s); const W = [[0, 5, 9, 2, 6], [5, 0, 4, 8, 3], [9, 4, 0, 7, 1], [2, 8, 7, 0, 10], [6, 3, 1, 10, 0]]; return [...W.map(r => r.join(' ')), ...L.slice(5)].join('\n') + '\n'; }),
  a6q3: edit('a6q3', s => lines(s).map(l => { const t = l.trim().split(/\s+/); if (t.length === 3) t[2] = String(parseInt(t[2]) % 5 + 2); return t.join(' '); }).join('\n') + '\n'),
  a6q4: '999 3\n999 6\n999 9\n',
  a7q1: edit('a7q1', s => ['1 1 1 6', '2 -1 3 9', '3 2 -1 4', ...lines(s).slice(3)].join('\n') + '\n'),
  a7q2: edit('a7q2', s => lastCol(s, ['95.3', '20.1', '3.4', '1.5'])),
  a7q3: edit('a7q3', s => lastCol(s, ['8', '20', '-9', '12'])),
  a7q4: edit('a7q4', s => lastCol(s, ['20', '18', '16', '15', '19', '17'])),
  a7q5: edit('a7q5', s => lastCol(s, ['5', '11', '6'])),
  a7q6: edit('a7q6', s => { const L = lines(s); return ['1.1', ...lastCol(L.slice(1).join('\n'), ['10', '15', '14', '18', '16', '20']).trim().split('\n')].join('\n') + '\n'; }),
};

const out = {};
for (const [id, text] of Object.entries(V)) {
  const p = P[id], name = p.inputs[0].name;
  const files = Object.fromEntries(p.inputs.map(f => [f.name, f.content])); files[name] = text;
  let r;
  for (let t = 0; t < 3; t++) { try { r = await run({ name: p.source, source: p.solution, files, expected: p.expected.map(e => e.name) }); break; } catch (e) { await new Promise(s => setTimeout(s, 2000)); } }
  const got = r && r.ok && r.code === 0 && p.expected.every(e => r.outputs.some(o => o.name.toLowerCase() === e.name.toLowerCase()));
  const same = got && p.expected.every(e => r.outputs.find(o => o.name.toLowerCase() === e.name.toLowerCase()).content === e.content);
  console.log(id, got ? (same ? 'SAME OUTPUT (skipped)' : 'ok') : 'FAILED ' + (r ? r.stderr || r.code : 'no run'));
  if (got && !same) out[id] = { files: { [name]: text }, out: Object.fromEntries(p.expected.map(e => [e.name, r.outputs.find(o => o.name.toLowerCase() === e.name.toLowerCase()).content])) };
  await new Promise(s => setTimeout(s, 700));
}
writeFileSync(new URL('../src/hidden.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'hidden tests written');
