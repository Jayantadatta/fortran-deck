// End-to-end test of the compiler and checker against the real Compiler Explorer service.
// node scripts/test-compiler.mjs            all tests
// node scripts/test-compiler.mjs quick      skip the 41 sheet solutions and the 20 s timeout
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
const { run } = await import('../src/compiler.js');
const { evaluate } = await import('../src/judge.js');
const content = JSON.parse(readFileSync(new URL('../src/content.json', import.meta.url), 'utf8'));
const quick = process.argv.includes('quick');
const P = Object.fromEntries(content.problems.map(p => [p.id, p]));
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + info)); if (!cond) fails++; };
const check = (p, source) => run({ name: p.source, source, files: Object.fromEntries(p.inputs.map(f => [f.name, f.content])), expected: p.expected.map(e => e.name) }).then(r => ({ r, v: evaluate(p, content.questions[p.id], r) }));
const pause = ms => new Promise(r => setTimeout(r, ms));

// 1. keyboard input in every common shape
const sum = `program s
  implicit none
  integer :: n, i
  real(8) :: a, t
  read(*,*) n
  t = 0
  do i = 1, n
    read(*,*) a
    t = t + a
  end do
  print '(f0.2)', t
end program s`;
for (const [label, stdin] of [['one per line', '3\n1.5\n2\n3.5\n'], ['no final newline', '3\n1.5\n2\n3.5'], ['windows line ends', '3\r\n1.5\r\n2\r\n3.5\r\n'], ['blank lines between', '3\n\n1.5\n2\n\n3.5\n']]) {
  const r = await run({ source: sum, stdin });
  ok('stdin ' + label, r.ok && r.stdout.trim() === '7.00', JSON.stringify(r.stdout + r.stderr).slice(0, 200));
}
for (const [label, stdin] of [['spaces', '1.5 2 3.5'], ['commas', '1.5, 2, 3.5'], ['lines', '1.5\n2\n3.5']]) {
  const r = await run({ source: `program o\n  real(8) :: a, b, c\n  read(*,*) a, b, c\n  print '(f0.2)', a + b + c\nend program o`, stdin });
  ok('one read, values split by ' + label, r.ok && r.stdout.trim() === '7.00', r.stdout + r.stderr.slice(0, 100));
}
{
  const r = await run({ source: sum, stdin: '3 1.5 2 3.5' });
  ok('separate reads on one line explain the fix', r.errors.some(e => /end of file/i.test(e.msg)), r.stderr.slice(0, 100));
}
{
  const r = await run({ source: `program t\n  character(len=40) :: name\n  integer :: age\n  read(*,'(a)') name\n  read(*,*) age\n  print *, trim(name), age\nend program t`, stdin: 'Rahim Uddin\n21\n' });
  ok('stdin text line then number', r.ok && /Rahim Uddin\s+21/.test(r.stdout), r.stdout);
}
{
  const r = await run({ source: sum, stdin: '' });
  ok('missing keyboard input is reported', r.errors.some(e => e.type === 'runtime' && /end of file/i.test(e.msg)), r.stderr.slice(0, 200));
}
{
  const r = await run({ source: `program m\n  integer :: a(3,3), i\n  read(*,*) (a(i,:), i = 1, 3)\n  print '(3i4)', (a(i,:), i = 1, 3)\nend program m`, stdin: '1 2 3\n4 5 6\n7 8 9\n' });
  ok('stdin matrix with implied do', r.ok && r.stdout.trim().split('\n').length === 3 && /7\s+8\s+9/.test(r.stdout), r.stdout);
}

// 2. input and output files the user names
{
  const r = await run({ source: `program f\n  integer :: n, i, x, s\n  open(10, file='data.txt')\n  open(20, file='result.txt')\n  read(10,*) n\n  s = 0\n  do i = 1, n\n    read(10,*) x\n    s = s + x\n  end do\n  write(20,*) 'sum', s\n  close(20)\nend program f`, files: { 'data.txt': '4\n10\n20\n30\n40\n' } });
  const o = r.outputs.find(x => x.name === 'result.txt');
  ok('own input file and output file', r.ok && o && /sum\s+100/.test(o.content) && !r.outputs.find(x => x.name === 'data.txt'), JSON.stringify(r.outputs));
}
{
  const r = await run({ source: `program f\n  integer :: x\n  open(10, file='nothere.txt', status='old')\n  read(10,*) x\nend program f` });
  ok('missing input file is reported', r.errors.some(e => e.type === 'runtime'), r.stderr.slice(0, 200));
}
{
  const r = await run({ source: `program f\n  open(20, file='out.txt')\n  write(20,*) 'kept'\n  stop\nend program f` });
  ok('file is returned after STOP without close', (r.outputs.find(x => x.name === 'out.txt') || {}).content?.includes('kept'), JSON.stringify(r.outputs));
}

// 3. wrong code is caught
{
  const r = await run({ source: `program e\n  implicit none\n  x = 1\nend program e` });
  ok('compile error has line and hint', !r.ok && r.errors.some(e => e.line === 3), JSON.stringify(r.errors));
}
{
  const r = await run({ source: `program e\n  integer :: a(3), i\n  i = 5\n  a(i) = 1\nend program e` });
  ok('array out of bounds is a runtime error', r.errors.some(e => e.type === 'runtime'), r.stderr.slice(0, 200));
}
for (const id of ['a2q1', 'a4q1', 'a7q1']) {
  const p = P[id];
  const { v: blank } = await check(p, `program x\n${p.expected.map((e, i) => `  open(${20 + i}, file='${e.name}')`).join('\n')}\n  write(20,*) 'nothing'\nend program x`);
  ok(id + ' output with no answers fails', !blank.pass, blank.title);
  await pause(500);
}
// typical logic mistakes: each must turn Pass into a fail
const BUGS = [
  ['a2q1', 'f = x**3 - 4.0d0*x - 9.0d0', 'f = x**3 - 4.0d0*x - 8.0d0', 'wrong function'],
  ['a2q1', 'p = (a + b)/2.0d0', 'p = (a + b)/3.0d0', 'wrong midpoint'],
  ['a4q1', 'r1 = (f .and. b) .or. (f .and. c) .or. (b .and. c)', 'r1 = (f .or. b) .or. (f .and. c) .or. (b .and. c)', '.or. for .and.'],
  ['a7q1', 'a(i,:) = a(i,:) - a(i,k)/a(k,k)*a(k,:)', 'a(i,:) = a(i,:) + a(i,k)/a(k,k)*a(k,:)', 'wrong sign in elimination'],
  ['a5q4', 't = t + 2*y', 't = t + 3*y', 'wrong trapezoid weight'],
  ['a3q1', 'p = (xp - x(1))/h', 'p = (xp - x(2))/h', 'wrong p'],
];
for (const [id, from, to, what] of BUGS) {
  const p = P[id];
  if (!p.solution.includes(from)) { ok(id + ' ' + what, false, 'line not found in solution'); continue; }
  const { v } = await check(p, p.solution.replace(from, to));
  ok(id + ' ' + what + ' fails', !v.pass, v.title);
  await pause(500);
}

// deeper checks: right output but the code does not answer the question
{
  const R = await import('../src/rules.js');
  const H = JSON.parse(readFileSync(new URL('../src/hidden.json', import.meta.url), 'utf8'));
  // every sheet solution passes the code rules
  const bad = content.problems.filter(p => R.codeIssues(p.id, p.solution, p, content.questions[p.id]).length);
  ok('all sheet solutions pass the code rules', !bad.length, bad.map(p => p.id).join(' '));
  // typed answers: print the expected file as text
  const p1 = P.a2q1, typed = `program a2q1\n  open(20, file='out2q1.txt')\n${p1.expected[0].content.trim().split('\n').map(l => `  write(20,'(a)') '${l.replace(/'/g, "''")}'`).join('\n')}\n  do i = 1, 1\n  end do\n  p = (a + b)/2\nend program a2q1`;
  ok('a2q1 typed answers are refused', R.codeIssues('a2q1', typed, p1, content.questions.a2q1).some(m => /typed/.test(m)));
  const g = P.a1q6.solution.replace(/recursive\s+/gi, '');
  ok('a1q6 without recursion is refused', R.codeIssues('a1q6', g, P.a1q6, content.questions.a1q6).some(m => /recurs/.test(m)));
  // hidden tests: the sheet solution passes, a data-locked copy fails
  const hid = async (id, src) => { const p = P[id]; const base = Object.fromEntries(p.inputs.map(f => [f.name, f.content])); const ex = p.expected.map(e => e.name);
    const r1 = await run({ name: p.source, source: src, files: base, expected: ex }); await pause(400);
    const r2 = await run({ name: p.source, source: src, files: { ...base, ...H[id].files }, expected: ex }); await pause(400);
    return R.hiddenOk(p, r1.outputs, r2.outputs, H[id]); };
  for (const id of Object.keys(H)) { const h = await hid(id, P[id].solution); ok(id + ' sheet solution passes its hidden test', h.ok, h.why); }
  const lock = [['a3q4', 'read(10,*) xp', 'read(10,*) xp\n    xp = 1.25d0'], ['a5q4', 'read(10,*) a, b, n', 'read(10,*) a, b, n\n    a = 0d0; b = 2.4d0; n = 30']];
  for (const [id, from, to] of lock) { const h = await hid(id, P[id].solution.replace(from, to)); ok(id + ' code locked to the sheet data fails the hidden test', !h.ok, h.why || 'passed'); }
}

// 4. endless loop, many runs at once
if (!quick) {
  const r = await run({ source: `program l\n  integer :: i\n  i = 0\n  do\n    i = i + 1\n  end do\nend program l` });
  ok('endless loop is stopped and reported', r.timedOut, r.stderr.slice(0, 200));
}
{
  const t0 = Date.now();
  const rs = await Promise.allSettled(Array.from({ length: 10 }, (_, k) => run({ source: `program p\n  print *, ${k} * 7\nend program p` })));
  const good = rs.filter((x, k) => x.status === 'fulfilled' && x.value.stdout.trim() === String(k * 7)).length;
  ok(`10 runs at once (${good}/10, ${((Date.now() - t0) / 1000).toFixed(1)} s)`, good === 10, rs.filter(x => x.status === 'rejected').map(x => x.reason.message).join(' | '));
}

// 5. every sheet solution passes Check
if (!quick) {
  for (const p of content.problems) {
    let res;
    for (let t = 0; t < 2 && !(res && res.v.pass); t++) { try { res = await check(p, p.solution); } catch (e) { res = { v: { pass: false, title: e.message } }; } }
    ok('solution ' + p.id, res.v.pass, res.v.title);
    await pause(300);
  }
}
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
