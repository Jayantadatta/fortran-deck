// Compiles and runs Fortran with real gfortran on Compiler Explorer (godbolt.org), free and without a server.
// Input files are sent along; at program exit a small routine prints every output file back, even after STOP.

import { fileNames } from './files.js';

const COMPILERS = ['gfortran142', 'gfortran143', 'gfortran152', 'gfortran142'];
const wait = ms => new Promise(r => setTimeout(r, ms));
const safe = n => /^[\w.\-]{1,60}$/.test(n);
const text = a => (a || []).map(x => x.text).join('\n');

function dumper(names) {
  const list = names.map(n => `'${n}'`).join(', ');
  return `
subroutine zz_dump() bind(C)
  integer :: u, ios, sz, i, j, k, n
  logical :: op, dup
  character(len=4000) :: line
  character(len=300) :: fn, nm(300)
  character(len=60), parameter :: lit(${names.length}) = [character(len=60) :: ${list}]
  n = 0
  do i = 1, size(lit)
    n = n + 1
    nm(n) = lit(i)
  end do
  do u = 1, 99
    if (u == 5 .or. u == 6) cycle
    inquire(unit=u, opened=op, name=fn, iostat=ios)
    if (ios /= 0 .or. .not. op) cycle
    close(u, iostat=ios)
    k = index(fn, '/', back=.true.)
    fn = fn(k+1:)
    dup = .false.
    do j = 1, n
      if (nm(j) == fn) dup = .true.
    end do
    if (.not. dup .and. n < 300) then
      n = n + 1
      nm(n) = fn
    end if
  end do
  do i = 1, n
    open(newunit=u, file=trim(nm(i)), status='old', action='read', iostat=ios)
    if (ios /= 0) cycle
    write(*,'(/,2a)') '@@ZZFILE@@', trim(nm(i))
    do
      read(u,'(a)',advance='no',size=sz,iostat=ios) line
      if (is_iostat_end(ios)) exit
      write(*,'(a)',advance='no') line(1:sz)
      if (ios /= 0) write(*,'(a)') ''
    end do
    close(u)
  end do
  write(*,'(/,a)') '@@ZZEND@@'
end subroutine zz_dump
`;
}

async function post(source, inputs, stdin, extra) {
  const body = JSON.stringify({
    source, lang: 'fortran', allowStoreCodeDebug: false, bypassCache: 2,
    options: { userArguments: '-Wall -fcheck=bounds -fdiagnostics-color=never ' + extra, executeParameters: { args: [], stdin: stdin || '' },
      compilerOptions: { executorRequest: true }, filters: { execute: true }, tools: [], libraries: [] },
    files: inputs,
  });
  let last = '';
  for (let i = 0; i < COMPILERS.length; i++) {
    if (i) await wait(1200 * i);
    try {
      const r = await fetch('https://godbolt.org/api/compiler/' + COMPILERS[i] + '/compile', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body });
      if (r.ok) return { json: await r.json(), compiler: COMPILERS[i] };
      last = r.status === 429 ? 'The compiler service is busy right now.' : 'The compiler service answered with error ' + r.status + '.';
    } catch { last = navigator.onLine === false ? 'You are offline. Connect to the internet and run again.' : 'Could not reach the compiler service.'; }
  }
  throw new Error(last + ' Tried 4 times; wait a few seconds and run again.');
}

/**
 * run({ name, source, files, stdin, expected }) -> { ok, errors: [{line, col, type, msg}], log, stdout, stderr, code, timedOut, outputs: [{name, content}], ms }
 * files: other files of the project (input files), { name: content }.
 */
export async function run({ name = 'main.f90', source, files = {}, stdin = '', expected = [], doRun = true }) {
  const src = String(source).replace(/\r\n/g, '\n');
  const inputs = Object.keys(files).filter(n => safe(n) && !/\.(f90|f95|f03|f|for)$/i.test(n)).map(n => ({ filename: n, contents: String(files[n]) }));
  const have = new Set(inputs.map(f => f.filename));
  const names = new Set(expected);
  for (const m of src.matchAll(/['"]([\w.\-]+\.\w{1,5})['"]/g)) names.add(m[1]);
  for (const n of fileNames(src)) names.add(n);   // any name, with or without an extension
  const outNames = [...names].filter(n => safe(n)).slice(0, 200);
  const lines = src.split('\n').length;
  const t0 = performance.now();
  const { json: r, compiler } = await post(src.replace(/\s*$/, '\n') + (doRun ? dumper(outNames) : ''), inputs, stdin, doRun ? '-Wl,-fini=zz_dump' : '');
  const br = r.buildResult || r;
  const fix = s => s.replace(/(\/app\/)?(example\.f90|<source>)/g, name).replace(/\x1b\[[0-9;]*m/g, '');
  const kept = []; let skip = false;
  for (const l of fix(text(br.stderr) + '\n' + text(br.stdout)).split('\n')) {
    const m = /^[^:]*:(\d+)[:.]/.exec(l);
    if (m) skip = +m[1] > lines;
    if (!skip) kept.push(l);
  }
  const log = kept.join('\n').trim();
  const res = { ok: br.code === 0, compiler: compiler.replace('gfortran', 'gfortran ').replace(/(\d)(\d)$/, '$1.$2'), log, errors: parseErrors(log), stdout: '', stderr: '', code: null, timedOut: false, outputs: [], ms: 0 };
  if (!res.ok || !doRun) { res.ms = performance.now() - t0; return res; }
  const so = text(r.stdout) ? text(r.stdout) + '\n' : '';
  const first = so.search(/\n?@@ZZ(FILE|END)@@/);
  res.stdout = first < 0 ? so : so.slice(0, first);
  const same = (a, b) => String(a).replace(/\r/g, '').replace(/\s+$/, '') === String(b).replace(/\r/g, '').replace(/\s+$/, '');
  const re = /@@ZZFILE@@(.*)\n([\s\S]*?)\n@@ZZ/g; let m;
  while ((m = re.exec(so))) {
    const n = m[1].trim();
    if (!(have.has(n) && same(files[n], m[2]))) res.outputs.push({ name: n, content: m[2] });
    re.lastIndex -= 4;
  }
  res.outputs.sort((a, b) => (a.name < b.name ? -1 : 1));
  res.stderr = text(r.stderr) + (r.truncated ? '\n(output was cut short: too long)' : '');
  res.code = r.code;
  res.timedOut = !!r.timedOut || /timed? ?out|killed|SIGKILL|SIGXCPU|SIGXFSZ|file size limit/i.test(res.stderr);
  if (res.timedOut) res.stderr += '\nThe program ran longer than the 20 second limit. Look for a loop that never ends.';
  const rt = /At line (\d+) of file \S+/.exec(res.stderr), rm = /Fortran runtime error: (.*)/.exec(res.stderr);
  if (rm) res.errors.push({ line: rt ? +rt[1] : 0, col: 1, type: 'runtime', msg: rm[1] });
  res.ms = performance.now() - t0;
  return res;
}

export function parseErrors(out) {
  const rows = []; let pend = null, m;
  for (const l of out.split('\n')) {
    if ((m = /^.*?:(\d+)[:.](\d+):\s*(Error|Warning|Fatal Error):\s*(.*)$/.exec(l))) rows.push({ line: +m[1], col: +m[2], type: m[3][0] === 'W' ? 'warning' : 'error', msg: m[4] });
    else if ((m = /^.*?:(\d+)(?:[:.](\d+))?:\s*$/.exec(l))) pend = { line: +m[1], col: +(m[2] || 1) };
    else if ((m = /^\s*(Error|Warning|Fatal Error):\s*(.*)$/.exec(l))) { rows.push({ line: pend ? pend.line : 0, col: pend ? pend.col : 1, type: m[1][0] === 'W' ? 'warning' : 'error', msg: m[2] }); pend = null; }
    else if (/undefined reference|ld returned/i.test(l)) rows.push({ line: 0, col: 1, type: 'error', msg: l.trim() });
  }
  return rows;
}

// Plain-language help for the messages students meet most.
export function hint(msg) {
  const H = [
    [/Unexpected data declaration/i, 'Declarations such as integer :: x must all come before the first statement that does something.'],
    [/has no IMPLICIT type/i, 'A variable is used but never declared. Add it to a declaration line such as integer :: name.'],
    [/Unclassifiable statement/i, 'Fortran cannot read this line. Look for a typo, a missing operator or a missing comma.'],
    [/Expecting END PROGRAM|END PROGRAM statement/i, 'A block is not closed. Check that every do, if and program has its end.'],
    [/Unexpected end of file/i, 'The file ends before end program. A do or if is probably not closed.'],
    [/Syntax error in (argument|OPEN|WRITE|READ)/i, 'Check the brackets, quotes and commas in this statement.'],
    [/Rank mismatch|Incompatible ranks/i, 'Array shapes do not match on the two sides.'],
    [/Index .* (above|below) .* bound|out of bounds/i, 'An array index goes past the size you declared.'],
    [/End of file/i, 'The program tried to read more than the input has. Each read(*,*) starts on a new line, so give every read its own line of input (open the Input tab), or read several values in one statement: read(*,*) a, b, c.'],
    [/Cannot open file|No such file/i, 'The file in open(...) does not exist. Data files are given under whatever name you open; check the spelling, or add your own file in the Input tab.'],
    [/Unterminated character constant/i, 'A quote is not closed on this line.'],
    [/Symbol .* at \(1\) already has basic type/i, 'This name is declared twice.'],
    [/WinMain|ld returned/i, 'Nothing to link: the file is empty or has no program block.'],
  ];
  for (const [re, h] of H) if (re.test(msg)) return h;
  return '';
}
