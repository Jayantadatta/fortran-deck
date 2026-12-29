// Check accepts other correct ways of writing the answers, and still refuses wrong or locked-in code.
// node scripts/test-styles.mjs     (uses the real Compiler Explorer service, about a minute)
import { readFileSync } from 'node:fs';
globalThis.window = globalThis;
const { run } = await import('../src/compiler.js');
const { evaluate } = await import('../src/judge.js');
const { codeIssues, readsFile, hiddenOk } = await import('../src/rules.js');
const { resolveInputs } = await import('../src/files.js');
const content = JSON.parse(readFileSync(new URL('../src/content.json', import.meta.url), 'utf8'));
const HIDDEN = JSON.parse(readFileSync(new URL('../src/hidden.json', import.meta.url), 'utf8'));
const P = Object.fromEntries(content.problems.map(p => [p.id, p])), Q = content.questions;
const readsKeyboard = code => code.split('\n').some(l => /^\s*read\s*(\(\s*(\*|5)\s*[,)]|\*\s*,)/i.test(l.replace(/!.*$/, '')));
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + info)); if (!cond) fails++; };

// the same steps as Check on the site (bench.js exec + deeper)
async function check(id, code, stdin = '') {
  const p = P[id];
  const kb = readsKeyboard(code) ? stdin : '';
  const { files } = resolveInputs(code, Object.fromEntries(p.inputs.map(f => [f.name, f.content])));
  const res = await run({ name: p.source, source: code, files, stdin: kb, expected: p.expected.map(e => e.name) });
  let v = evaluate(p, Q[id], res);
  if (!v.pass) return { v, res };
  const issues = codeIssues(id, code, p, Q[id]);
  if (issues.length) return { v: { pass: false, title: 'rules', summary: issues.join(' ') }, res };
  const hid = HIDDEN[id];
  if (hid && readsFile(code)) {
    const { files: f2 } = resolveInputs(code, { ...Object.fromEntries(p.inputs.map(f => [f.name, f.content])), ...hid.files });
    const r2 = await run({ name: p.source, source: code, files: f2, stdin: kb, expected: p.expected.map(e => e.name) });
    if (r2.code !== 0) return { v: { pass: false, title: 'hidden crash', summary: r2.stderr.slice(0, 200) }, res };
    const h = hiddenOk(p, res, r2, hid);
    if (!h.ok) return { v: { pass: false, title: 'hidden', summary: h.why }, res };
  }
  return { v, res };
}
const show = ({ v, res }) => v.title + ': ' + v.summary + (res && !res.ok ? ' | ' + res.log.slice(0, 200) : '') + (res && res.stderr ? ' | ' + res.stderr.slice(0, 150) : '');

const A1Q1 = (inName, outName, body) => `program mat
  implicit none
  integer :: a(4,4), i, j
  open(10, file='${inName}', status='old')
  do i = 1, 4
     read(10,*) a(i,:)
  end do
  close(10)
  open(10, file='${outName}')
${body}
end program mat`;
const A1Q1_BODY = `  write(10,*) 'Matrix A'
  do i = 1, 4
     write(10,'(4i3)') a(i,:)
  end do
  write(10,*) 'Even rows'
  write(10,'(4i3)') a(2,:)
  write(10,'(4i3)') a(4,:)
  write(10,*) 'Boundary'
  do i = 1, 4
     do j = 1, 4
        if (i==1 .or. i==4 .or. j==1 .or. j==4) then
           write(10,'(i3)',advance='no') a(i,j)
        else
           write(10,'(3x)',advance='no')
        end if
     end do
     write(10,*)
  end do
  write(10,*) 'B'
  do i = 1, 4
     do j = 1, 4
        if (i==1 .or. i==4 .or. j==1 .or. j==4) a(i,j) = 0
     end do
     write(10,'(4i3)') a(i,:)
  end do`;

const tests = [
  ['a1q1 renamed files, unit 10 reused, other layout', 'a1q1', A1Q1('matrix.txt', 'result.txt', A1Q1_BODY), true],
  ['a1q1 same code, names with no extension', 'a1q1', A1Q1('MATRIX', 'ans', A1Q1_BODY), true],
  ['a1q1 typed in, ignores the data', 'a1q1', A1Q1('in1q1.txt', 'out1q1.txt', `  write(10,*) 'Matrix A'
  write(10,*) '4 7 2 5'
  write(10,*) '1 6 8 3'
  write(10,*) '9 2 5 7'
  write(10,*) '3 8 1 4'
  write(10,*) '1 6 8 3'
  write(10,*) '3 8 1 4'
  write(10,*) '4 7 2 5'
  write(10,*) '1 3'
  write(10,*) '9 7'
  write(10,*) '3 8 1 4'
  write(10,*) '0 0 0 0'
  write(10,*) '0 6 8 0'
  write(10,*) '0 2 5 0'
  write(10,*) '0 0 0 0'`), false],
  ['a2q1 midpoint 0.5*(a+b), real(4), do while, screen only', 'a2q1', `program bis
  real :: a, b, c, old, e
  integer :: k
  a = 2.0; b = 3.0
  print *, 'f(2) =', g(a), 'f(3) =', g(b)
  k = 0; old = 0.0; e = 1.0
  do while (k == 0 .or. (b-a) >= 2e-4)
    k = k + 1
    c = 0.5*(a+b)
    e = abs(c-old)/abs(c)
    print '(i3,3f10.6,es12.4)', k, a, b, c, e
    if (g(a)*g(c) < 0) then
      b = c
    else
      a = c
    end if
    old = c
  end do
  print *, 'root', c
contains
  real function g(x)
    real :: x
    g = x**3 - 4*x - 9
  end function
end program`, true],
  ['a2q1 a+(b-a)/2 with a, b typed at the keyboard', 'a2q1', `program bis
  implicit none
  real(8) :: a, b, p, q
  integer :: n
  read(*,*) a, b
  open(7, file='bisect.txt')
  write(7,*) 'f(a)', f(a), 'f(b)', f(b)
  q = 0
  do n = 1, 30
    p = a + (b-a)/2
    if (n == 1) then
      write(7,'(i4,3f12.6)') n, a, b, p
    else
      write(7,'(i4,3f12.6,es12.4)') n, a, b, p, abs(p-q)/abs(p)
    end if
    if ((b-a)/2 < 1d-4) exit
    if (f(a)*f(p) < 0) then; b = p; else; a = p; end if
    q = p
  end do
  write(7,*) 'root', p
contains
  real(8) function f(x)
    real(8) :: x
    f = x**3 - 4*x - 9
  end function
end program`, true, '2 3\n'],
  ['a2q1 false position is refused', 'a2q1', `program fp
  real(8) :: a, b, p
  integer :: n
  a = 2; b = 3
  open(20, file='out2q1.txt')
  do n = 1, 14
    p = b - f(b)*(b-a)/(f(b)-f(a))
    write(20,'(i8,3f13.6)') n, a, b, p
    if (f(a)*f(p) < 0) then; b = p; else; a = p; end if
  end do
contains
  real(8) function f(x)
    real(8) :: x
    f = x**3 - 4*x - 9
  end function
end program`, false],
  ['a6q2 data opened as w.dat, answers on the screen', 'a6q2', P.a6q2.solution.replace("open(10, file='in_a6q2.txt')", "open(3, file='w.dat')").replace(/read\(10,/g, 'read(3,').replace("open(20, file='out_a6q2.txt')", '').replace(/write\(20,/g, 'write(*,'), true],
  ['a6q2 sheet solution still passes', 'a6q2', P.a6q2.solution, true],
  ['a7q1 data in the code, print* to the screen, starter file left empty', 'a7q1', `program a7q1
    implicit none
    real :: a(3,4), m, x(3)
    integer :: s, i, j, k
    open(10, file='in7q1.txt')
    open(20, file='out7q1.txt')
    do s = 1, 3
      if (s == 1) a = reshape([2.,4.,1., -1.,1.,2., 3.,6.,-1., 9.,18.,2.], [3,4])
      if (s == 2) a = reshape([3.,6.,9., 1.,2.,3., -2.,-4.,-6., 7.,14.,21.], [3,4])
      if (s == 3) a = reshape([2.,4.,6., 1.,2.,3., 1.,2.,3., 6.,12.,15.], [3,4])
      do k = 1, 2
        if (abs(a(k,k)) < 1.e-6) cycle
        do i = k+1, 3
          m = a(i,k)/a(k,k)
          a(i,:) = a(i,:) - m*a(k,:)
        enddo
      enddo
      print*, 'System', s
      if(maxval(abs(a(3,1:3)))<1.e-6)then
        if(abs(a(3,4))<1.e-6)then
          print*,'Infinite solutions'
        else
          print*,'No solution'
        endif
      else
        x(3) = a(3,4)/a(3,3)
        x(2) = (a(2,4) - a(2,3)*x(3))/a(2,2)
        x(1) = (a(1,4) - a(1,2)*x(2) - a(1,3)*x(3))/a(1,1)
        print*, 'Unique solution', x
      endif
    end do
  end program`, true],
];
for (const [name, id, code, want, stdin] of tests) {
  try { const r = await check(id, code, stdin || ''); ok(name, r.v.pass === want, show(r)); }
  catch (e) { ok(name, false, e.message); }
}
// rules that must still block
const noRec = P.a1q6.solution.replace(/recursive\s+/gi, '');
ok('a1q6 without recursion is refused', codeIssues('a1q6', noRec, P.a1q6, Q.a1q6).some(m => /recurs/i.test(m)));
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
