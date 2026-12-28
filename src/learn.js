// A picture of the idea and one checked YouTube video for each question.
// The most viewed matching video in YouTube search for each topic (views as of 2026-12-29).

const V = {
  basics: ["__2UgFNYgf8", "Fortran Tutorial", "Derek Banas", "378K"],
  array: ["dvMnZEt8maE", "Fortran arrays (Dimension)", "Cyprien Rusu", "36K"],
  sub: ["u1ODtjxNdnA", "Fortran subroutines", "Cyprien Rusu", "45K"],
  perfect: ["Zrv1EDIqHkY", "The oldest unsolved problem in math (perfect numbers)", "Veritasium", "22M"],
  mobius: ["fGbJrY75LU8", "What is the Möbius function?", "All Angles", "35K"],
  gcd: ["JUzYl1TYMcU", "GCD by the Euclidean algorithm", "Learn Math Tutorials", "1.2M"],
  bisect: ["3j0c_FhOt5U", "Bisection method", "Dr. Gajendra Purohit", "2.8M"],
  secant: ["Eud16189QRA", "Secant method, formula and examples", "Dr. Gajendra Purohit", "862K"],
  falsepos: ["FliKUWUVrEI", "Regula falsi (false position) method", "Dr. Gajendra Purohit", "1.8M"],
  fixed: ["yahnkyvVF20", "Fixed point iteration method", "Dr. Gajendra Purohit", "1.2M"],
  newton: ["7eHuQXMCOvA", "Newton-Raphson method", "Dr. Gajendra Purohit", "2.4M"],
  fwdbwd: ["Aw6LvaPtESE", "Newton's forward and backward interpolation", "Dr. Gajendra Purohit", "2.7M"],
  divdiff: ["OVfTwFbevwE", "Newton's divided difference", "Dr. Gajendra Purohit", "382K"],
  lagrange: ["zdyUwzOm1zw", "Lagrange interpolation", "Dr. Gajendra Purohit", "1.7M"],
  logic: ["wRMC-ttjhwM", "Truth table tutorial", "Best Friends Farm", "2.8M"],
  hanoi: ["q6RicK1FCUs", "Tower of Hanoi made easy", "Abdul Bari", "1.0M"],
  mersenne: ["PLL0mo5rHhk", "31 and Mersenne primes", "Numberphile", "1.6M"],
  recur: ["1sZxmHICwUU", "Recurrence relations and their solution", "Dr. Gajendra Purohit", "1.5M"],
  binom: ["s19dWIHficY", "Binomial theorem and Pascal's triangle", "The Organic Chemistry Tutor", "3.6M"],
  diff: ["FVx3rpahvzk", "Numerical differentiation", "Dr. Gajendra Purohit", "396K"],
  richardson: ["3S6CpBMcy_Y", "Richardson's extrapolation: example", "numericalmethodsguy", "205K"],
  integ: ["iviiGB5vxLA", "Trapezoidal and Simpson's rules", "Dr. Gajendra Purohit", "2.5M"],
  romberg: ["_BgF_b1MFSU", "Romberg integration", "Shree Ram Khaitu", "148K"],
  sort: ["Jdtq5uKz-w4", "Bubble sort algorithm", "mycodeschool", "1.9M"],
  tsp: ["dQr4wZCiJJ4", "Hamiltonian cycle", "Abdul Bari", "1.5M"],
  floyd: ["oNI0rf2P9gE", "All pairs shortest path (Floyd-Warshall)", "Abdul Bari", "3.8M"],
  base: ["M6c6Xw5mt90", "Convert decimal to any base", "Gate Smashers", "1.8M"],
  gauss: ["eDb6iugi6Uk", "Gaussian elimination and row echelon form", "The Organic Chemistry Tutor", "4.3M"],
  pivot: ["3aO2eG9lGk4", "Gaussian elimination with partial pivoting", "AF Math & Engineering", "226K"],
  jacobi: ["jPv5pP1kOco", "Jacobi iterative method", "Dr. Gajendra Purohit", "1.0M"],
  seidel: ["gxy6VI1hEfs", "Gauss-Seidel method", "Dr. Gajendra Purohit", "1.3M"],
  lu: ["dwu2A3-lTGU", "LU decomposition method", "Dr. Gajendra Purohit", "1.2M"],
  sor: ["im7umLZIeEE", "Successive over-relaxation (SOR)", "MKS Tutorials", "268K"],
};

// [diagram, video]
const MAP = {
  a1q1: ['matrix', 'array'], a1q2: ['chars', 'basics'], a1q3: ['format', 'basics'], a1q4: ['divisors', 'perfect'], a1q5: ['factor', 'mobius'], a1q6: ['stack', 'gcd'],
  a2q1: ['bisect', 'bisect'], a2q2: ['secant', 'secant'], a2q3: ['secant', 'falsepos'], a2q4: ['cobweb', 'fixed'], a2q5: ['tangent', 'newton'],
  a3q1: ['interp', 'fwdbwd'], a3q2: ['interp', 'fwdbwd'], a3q3: ['interp', 'divdiff'], a3q4: ['interp', 'lagrange'],
  a4q1: ['truth', 'logic'], a4q2: ['truth', 'logic'], a4q3: ['truth', 'logic'], a4q4: ['truth', 'logic'], a4q5: ['hanoi', 'hanoi'], a4q6: ['factor', 'mersenne'], a4q7: ['hanoi', 'mersenne'],
  a4q8: ['growth', 'recur'], a4q9: ['pyramid', 'recur'], a4q10: ['growth', 'recur'], a4q11: ['pascal', 'binom'],
  a5q1: ['deriv', 'diff'], a5q2: ['deriv', 'richardson'], a5q3: ['deriv', 'diff'], a5q4: ['trap', 'integ'], a5q5: ['trap', 'romberg'],
  a6q1: ['bars', 'sort'], a6q2: ['graph', 'tsp'], a6q3: ['graph', 'floyd'], a6q4: ['ladder', 'base'],
  a7q1: ['elim', 'gauss'], a7q2: ['elim', 'pivot'], a7q3: ['iterate', 'jacobi'], a7q4: ['iterate', 'seidel'], a7q5: ['lu', 'lu'], a7q6: ['iterate', 'sor'],
};

// shared drawing bits; colours come from the site's tokens so the pictures follow the theme
const W = 320, H = 180;
const svg = (body, label) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" class="dg">${body}</svg>`;
const axis = `<line x1="16" y1="120" x2="304" y2="120" class="ax"/><line x1="40" y1="16" x2="40" y2="164" class="ax"/>`;
const t = (x, y, s, c = '') => `<text x="${x}" y="${y}" class="${c}">${s}</text>`;
const dot = (x, y, c = 'pt') => `<circle cx="${x}" cy="${y}" r="4" class="${c}"/>`;
const curve = 'M50 160 C 120 150, 170 120, 200 95 S 270 30, 300 20';   // rising curve crossing y=120 near x=175

const D = {
  bisect: ['The root is inside [a, b] because f changes sign. Halve the interval and keep the half where the sign still changes.',
    axis + `<path d="${curve}" class="cv"/><line x1="90" y1="112" x2="90" y2="128" class="mk"/><line x1="260" y1="112" x2="260" y2="128" class="mk"/><line x1="175" y1="108" x2="175" y2="132" class="ac"/>` +
    `<rect x="90" y="138" width="85" height="6" rx="3" class="band"/>` + t(84, 108, 'a') + t(256, 108, 'b') + t(166, 104, 'p', 'acc') + t(92, 160, 'keep this half', 'sm')],
  secant: ['Join two points of the curve with a straight line. Where the line crosses the x axis is the next guess.',
    axis + `<path d="${curve}" class="cv"/><line x1="70" y1="168" x2="290" y2="22" class="ac"/>` + dot(105, 145) + dot(270, 35) + dot(146, 120, 'pa') + t(96, 168, 'x0') + t(262, 58, 'x1') + t(136, 112, 'x2', 'acc')],
  tangent: ['Draw the tangent at your guess. Where the tangent hits the x axis is the next, better guess: x1 = x0 - f(x0)/f\'(x0).',
    axis + `<path d="${curve}" class="cv"/><line x1="160" y1="170" x2="300" y2="10" class="ac"/>` + dot(250, 59) + dot(205, 120, 'pa') + `<line x1="250" y1="59" x2="250" y2="120" class="mk"/>` + t(244, 136, 'x0') + t(196, 136, 'x1', 'acc')],
  cobweb: ['Rewrite f(x) = 0 as x = g(x). Start anywhere and repeat x = g(x): the steps spiral in to where y = x meets y = g(x).',
    `<line x1="30" y1="170" x2="190" y2="10" class="mk"/><path d="M30 60 Q 110 80 190 130" class="cv"/>` +
    `<path d="M60 170 V 68 H 98 V 77 H 122 V 92 H 108 V 85" class="ac fill-none"/>` + dot(112, 88, 'pa') + t(196, 18, 'y = x', 'sm') + t(196, 134, 'y = g(x)', 'sm') + t(54, 178, 'x0', 'sm')],
  interp: ['Known points of a table, and one smooth polynomial through all of them. Read the curve between the points to estimate a missing value.',
    axis + `<path d="M50 140 C 100 130, 140 90, 180 80 S 260 40, 300 30" class="cv"/>` + [[60, 137], [120, 114], [180, 80], [240, 52], [295, 31]].map(([x, y]) => dot(x, y)).join('') +
    `<line x1="150" y1="98" x2="150" y2="120" class="ac"/>` + dot(150, 98, 'pa') + t(140, 136, 'x', 'acc')],
  deriv: ['The slope of the line through f(x-h) and f(x+h) is close to the true slope at x. Smaller h means a closer answer.',
    axis + `<path d="${curve}" class="cv"/><line x1="110" y1="170" x2="290" y2="40" class="ac"/>` + dot(150, 140) + dot(240, 76) + dot(196, 104, 'pa') + t(140, 162, 'x-h') + t(232, 98, 'x+h') + t(190, 92, 'x', 'acc')],
  trap: ['Cut the area into strips. Each strip is a trapezoid; add their areas. Simpson uses curves instead of straight tops.',
    `<line x1="16" y1="150" x2="304" y2="150" class="ax"/><path d="M50 110 C 110 60, 200 40, 290 90" class="cv"/>` +
    [[50, 110, 110, 74], [110, 74, 170, 57], [170, 57, 230, 58], [230, 58, 290, 90]].map(([a, b, c, d]) => `<path d="M${a} 150 V${b} L${c} ${d} V150 Z" class="strip"/>`).join('') + t(48, 166, 'a', 'sm') + t(286, 166, 'b', 'sm') + t(160, 140, 'h', 'sm')],
  elim: ['Use row operations to make zeros below the diagonal, then solve from the last row upward (back substitution).',
    mat(30, 30, ['2 -1 3 | 9', '4 1 6 | 18', '1 2 -1 | 2'], []) + `<path d="M150 90 H 175" class="ac"/><path d="M168 84 L176 90 L168 96" class="ac fill-none"/>` + mat(185, 30, ['2 -1 3 | 9', '0 3 0 | 6', '0 0 -2.5 | -2.5'], [[1, 0], [2, 0], [2, 1]]) + t(200, 160, 'then x3, x2, x1', 'sm')],
  lu: ['Split A into a lower triangle L and an upper triangle U. Solve Ly = b first, then Ux = y.',
    tri(20, 40, 'full', 'A') + t(112, 95, '=') + tri(125, 40, 'low', 'L') + t(217, 95, '×') + tri(230, 40, 'up', 'U')],
  iterate: ['Guess all unknowns, then improve them again and again. Each sweep moves closer, until the change is tiny.',
    `<line x1="20" y1="120" x2="300" y2="120" class="ax"/>` + [[40, 0.35], [130, 0.6], [190, 0.8], [228, 0.9], [252, 1]].map(([x, o], i) => `<circle cx="${x}" cy="120" r="6" class="pt" style="opacity:${o}"/>` + t(x - 6, 146, 'x' + i, 'sm')).join('') +
    `<line x1="270" y1="100" x2="270" y2="140" class="ac"/>` + t(258, 92, 'answer', 'acc sm') + `<path d="M50 104 Q 150 70 245 104" class="mk fill-none"/>`],
  matrix: ['A matrix is read row by row into a 2D array a(i, j): i picks the row, j the column.',
    grid(70, 20, 4, 4, (i, j) => (i === 0 || i === 3 || j === 0 || j === 3) ? 'edge' : '') + t(210, 50, 'a(1, j): first row', 'sm') + t(210, 80, 'a(i, 1): first column', 'sm') + t(210, 110, 'edges: boundary', 'sm acc')],
  chars: ['A string is an array of characters. Loop over positions 1 to len_trim(s) to count, reverse or replace them.',
    'DHAKA'.split('').map((c, i) => `<rect x="${40 + i * 48}" y="60" width="40" height="44" rx="6" class="box"/>` + t(54 + i * 48, 88, c, 'big') + t(56 + i * 48, 124, String(i + 1), 'sm')).join('') + t(40, 150, "s(i:i) is the i-th character", 'sm')],
  format: ['F, E and ES show the same number in different shapes. The width w includes the sign, the digits and the point.',
    t(40, 50, "F10.4   →     3.1416", 'mono') + t(40, 90, "E12.4   →   0.3142E+01", 'mono') + t(40, 130, "ES12.4  →   3.1416E+00", 'mono')],
  divisors: ['Check every number from 1 to n/2. If it divides n, it is a divisor. A perfect number equals the sum of its divisors.',
    t(40, 60, '28 = 1 + 2 + 4 + 7 + 14', 'big') + t(40, 100, 'divisors of 28 (except 28)', 'sm') + `<line x1="40" y1="70" x2="300" y2="70" class="mk"/>`],
  factor: ['Break the number into prime factors. Möbius: 0 if a prime repeats, otherwise ±1 by the number of primes.',
    `<text x="150" y="36" class="big">30</text><line x1="160" y1="44" x2="110" y2="80" class="mk"/><line x1="160" y1="44" x2="210" y2="80" class="mk"/>` + t(100, 98, '2', 'big acc') + t(204, 98, '15', 'big') + `<line x1="214" y1="106" x2="184" y2="136" class="mk"/><line x1="214" y1="106" x2="244" y2="136" class="mk"/>` + t(176, 154, '3', 'big acc') + t(238, 154, '5', 'big acc') + t(30, 170, '3 different primes → μ(30) = -1', 'sm')],
  stack: ['A recursive function calls itself on a smaller problem until it reaches the base case, then the answers return up the stack.',
    ['gcd(48, 18)', 'gcd(18, 12)', 'gcd(12, 6)', 'gcd(6, 0) = 6'].map((s, i) => `<rect x="${40 + i * 14}" y="${20 + i * 36}" width="200" height="30" rx="6" class="box ${i === 3 ? 'hl' : ''}"/>` + t(52 + i * 14, 40 + i * 36, s, 'mono')).join('')],
  truth: ['List every combination of T and F, then work out each column from the ones before it.',
    tbl(40, 24, ['p', 'q', 'p → q', 'p ↔ q'], [['T', 'T', 'T', 'T'], ['T', 'F', 'F', 'F'], ['F', 'T', 'T', 'F'], ['F', 'F', 'T', 'T']])],
  hanoi: ['To move n disks: move n-1 to the spare peg, move the biggest, move the n-1 back on top. That takes 2^n - 1 moves.',
    [70, 160, 250].map(x => `<rect x="${x - 3}" y="40" width="6" height="110" class="peg"/>`).join('') + `<rect x="20" y="150" width="280" height="8" rx="3" class="peg"/>` +
    [[70, 100], [70, 76], [70, 54]].map(([x, w], i) => `<rect x="${x - w / 2}" y="${132 - i * 18}" width="${w}" height="16" rx="5" class="${i === 0 ? 'disk big' : 'disk'}"/>`).join('') + t(130, 30, 'move n-1, then 1, then n-1', 'sm')],
  growth: ['Each new term comes from the ones before it. Compute them in a loop and compare with the exact formula.',
    axis + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<rect x="${52 + i * 28}" y="${120 - 4 * 1.45 ** i}" width="18" height="${4 * 1.45 ** i}" rx="3" class="strip"/>`).join('') + t(52, 140, 'a1  a2  a3  ...', 'sm')],
  pyramid: ['Layer k of the pyramid has k × k crates. The total is the sum of squares, done by recursion: P(n) = P(n-1) + n².',
    [1, 2, 3, 4].map(k => Array.from({ length: k }, (_, i) => `<rect x="${160 - k * 14 + i * 28}" y="${10 + k * 32}" width="26" height="26" rx="3" class="box"/>`).join('')).join('')],
  pascal: ['Each number is the sum of the two above it. Row n gives the coefficients of (a + b)^n.',
    [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1], [1, 4, 6, 4, 1]].map((r, i) => r.map((v, j) => t(160 - i * 20 + j * 40 - 4, 30 + i * 30, v, i === 4 ? 'big acc' : 'big')).join('')).join('')],
  bars: ['Bubble sort swaps neighbours that are out of order; after each pass the biggest value sits at the end. Binary search then halves the sorted list.',
    [5, 2, 8, 3, 9, 1, 6].map((v, i) => `<rect x="${40 + i * 36}" y="${150 - v * 14}" width="26" height="${v * 14}" rx="3" class="${i === 2 || i === 3 ? 'strip hl' : 'strip'}"/>`).join('') + t(110, 172, 'swap 8 and 3', 'sm acc')],
  graph: ['Vertices joined by weighted edges. Try routes and keep the cheapest, or update every distance through each middle vertex.',
    [[80, 40, 240, 40, '5'], [80, 40, 80, 140, '3'], [240, 40, 240, 140, '4'], [80, 140, 240, 140, '6'], [80, 40, 240, 140, '9']].map(([a, b, c, d, w]) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" class="mk"/>` + t((a + c) / 2 + 4, (b + d) / 2 - 4, w, 'sm')).join('') +
    [[80, 40, 'A'], [240, 40, 'B'], [240, 140, 'C'], [80, 140, 'D']].map(([x, y, n]) => `<circle cx="${x}" cy="${y}" r="14" class="box"/>` + t(x - 5, y + 5, n)).join('')],
  ladder: ['Divide by the base again and again. The remainders, read from the bottom up, are the digits.',
    ['241 ÷ 8 = 30  r 1', '30 ÷ 8 = 3   r 6', '3 ÷ 8 = 0    r 3'].map((s, i) => t(40, 46 + i * 34, s, 'mono')).join('') + `<path d="M260 120 V 40" class="ac"/><path d="M254 48 L260 38 L266 48" class="ac fill-none"/>` + t(212, 158, '241 = (361) base 8', 'sm acc')],
};

function mat(x, y, rows, zeros) {
  return `<rect x="${x}" y="${y}" width="110" height="110" rx="6" class="box"/>` + rows.map((r, i) => t(x + 10, y + 30 + i * 32, r.split(' ').map((c, j) => zeros.some(([a, b]) => a === i && b === j) ? `<tspan class="acc">${c}</tspan>` : c).join(' '), 'mono sm')).join('');
}
function tri(x, y, kind, label) {
  const p = kind === 'low' ? `M${x} ${y} L${x} ${y + 90} L${x + 90} ${y + 90} Z` : kind === 'up' ? `M${x} ${y} L${x + 90} ${y} L${x + 90} ${y + 90} Z` : `M${x} ${y} H${x + 90} V${y + 90} H${x} Z`;
  return `<rect x="${x}" y="${y}" width="90" height="90" rx="4" class="box"/><path d="${p}" class="strip"/>` + t(x + 38, y + 112, label, 'big');
}
function grid(x, y, n, m, cls) {
  let s = ''; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) s += `<rect x="${x + j * 32}" y="${y + i * 32}" width="28" height="28" rx="4" class="box ${cls(i, j) === 'edge' ? 'hl' : ''}"/>`;
  return s;
}
function tbl(x, y, head, rows) {
  const w = 60;
  return head.map((h, j) => t(x + j * w, y + 10, h, 'mono acc')).join('') + rows.map((r, i) => r.map((c, j) => t(x + j * w + 6, y + 40 + i * 28, c, 'mono')).join('')).join('');
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** learnHtml(id) -> the picture and the video card, or '' */
export function learnHtml(id) {
  const m = MAP[id]; if (!m) return '';
  const d = D[m[0]], v = V[m[1]];
  const fig = d ? `<figure class="learn-fig">${svg(d[1], esc(d[0]))}<figcaption>${esc(d[0])}</figcaption></figure>` : '';
  const vid = v ? `<a class="learn-vid" href="https://www.youtube.com/watch?v=${v[0]}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${v[0]}/mqdefault.jpg" alt="" loading="lazy" width="160" height="90"><span><b>${esc(v[1])}</b><small>${esc(v[2])} on YouTube, ${v[3]} views</small></span></a>` : '';
  return `<div class="learn">${fig}${vid}</div>`;
}
