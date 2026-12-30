import './styles.css';
import { inject } from '@vercel/analytics';
import content from './content.json';
import { mountBench, groups, MARK, Q, P, label, AUTHOR, AUTHOR_URL } from './bench.js';
import { cardCanvas } from './cards.js';
import { icon } from './icons.js';
import { getUsage, gaugeSvg, usageText, left } from './usage.js';
import { sound } from './sound.js';
import * as store from './store.js';
import { esc, $, $$, reduced, ask, toast } from './ui.js';
import { mountRoom } from './room.js';

const app = document.getElementById('app');
const REPO = 'https://github.com/Jayantadatta/fortran-deck';
const LAB = 'https://fortran-practice-lab.vercel.app';
let bench = null, deck = null, room = null;

const codeLines = id => P[id].solution.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim() && !/^\s*!/.test(l));

const STAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"/></svg>';

// star ratings: anyone can rate once per browser (rating again replaces it); the average is live
function mountRating() {
  const box = $('#rate'); if (!box) return;
  let id = store.get('rateid', '');
  if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); store.set('rateid', id); }
  const mine = () => store.get('myrate', 0);
  const paint = n => $$('.stars button', box).forEach(b => b.classList.toggle('on', +b.dataset.s <= n));
  const show = r => { const t = $('#rate-avg'); if (!t || !r || !r.ok) return; t.textContent = r.count ? `${r.avg.toFixed(1)} out of 5 from ${r.count} rating${r.count > 1 ? 's' : ''}` : 'Be the first to rate it'; };
  const load = () => fetch('/api/rate', { cache: 'no-store' }).then(x => x.json()).then(show).catch(() => {});
  paint(mine());
  $$('.stars button', box).forEach(b => {
    b.onmouseenter = () => paint(+b.dataset.s);
    b.onfocus = () => paint(+b.dataset.s);
    b.onclick = async () => {
      const n = +b.dataset.s; store.set('myrate', n); paint(n);
      $$('.stars button', box).forEach(x => x.setAttribute('aria-pressed', +x.dataset.s === n));
      $('#rate-q').textContent = 'Your rating';
      try { const r = await fetch('/api/rate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, stars: n }) }).then(x => x.json()); show(r); toast(r.ok ? 'Thanks for rating' : 'Could not save your rating. Try again later.'); }
      catch { toast('Could not save your rating. Try again later.'); }
    };
  });
  $('.stars', box).onmouseleave = () => paint(mine());
  $('.stars', box).addEventListener('focusout', () => paint(mine()));
  load();
  const t = setInterval(() => { if (!document.body.contains(box)) clearInterval(t); else if (!document.hidden) load(); }, 30e3);
}

// hero: a Mandelbrot loop typed onto the page, coloured like the editor
const K = t => `<span class="k">${t}</span>`, N = t => `<span class="n">${t}</span>`, F = t => `<span class="f">${t}</span>`, C = t => `<span class="c">${t}</span>`, S = t => `<span class="s">${t}</span>`;
const HERO_CODE = [
  C('! Mandelbrot set: z = z**2 + c'),
  `${K('do')} j = ${N('12')}, ${N('-12')}, ${N('-1')}`,
  `   ${K('do')} i = ${N('-39')}, ${N('20')}`,
  `      c = ${F('cmplx')}(i/${N('20.0')}, j/${N('10.0')})`,
  `      z = ${N('0')}`,
  `      ${K('do')} k = ${N('1')}, ${N('50')}`,
  `         z = z**${N('2')} + c`,
  `         ${K('if')} (${F('abs')}(z) > ${N('2')}) ${K('exit')}`,
  `      ${K('end do')}`,
  `      row(i+${N('40')}:i+${N('40')}) = ${F('merge')}(${S("'#'")}, ${S("' '")}, k > ${N('50')})`,
  `   ${K('end do')}`,
  `   ${K('print')} ${S("'(a)'")}, row`,
  `${K('end do')}`,
].map(l => `<span class="l">${l}</span>`).join('');

// types the hero code one character at a time; the full code is already in the page without scripting
function typeCode(pre) {
  if (!pre || reduced()) return;
  const nodes = [], walk = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) nodes.push([walk.currentNode, walk.currentNode.nodeValue]);
  nodes.forEach(([n]) => { n.nodeValue = ''; });
  const caret = document.createElement('span'); caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');
  let i = 0, j = 0;
  const step = () => {
    if (!document.body.contains(pre)) return;
    if (i >= nodes.length) { pre.lastElementChild.appendChild(caret); caret.classList.add('done'); return; }
    const [n, full] = nodes[i];
    n.nodeValue = full.slice(0, ++j);
    n.parentNode.insertBefore(caret, n.nextSibling);
    const ch = full[j - 1];
    if (j >= full.length) { i++; j = 0; }
    setTimeout(step, ch === ' ' ? 12 : 26 + Math.random() * 30);
  };
  setTimeout(step, 700);
}

function home() {
  const prog = store.progress();
  const sample = 'a7q1', p = P[sample];
  const firstOpen = (() => { for (const g of groups()) for (const x of g.list) if (!(prog[x.id] && prog[x.id].pass)) return x.id; return 'a1q1'; })();
  const started = Object.keys(prog).length > 0;
  const total = Object.keys(P).length, passed = Object.values(prog).filter(x => x.pass).length;
  app.innerHTML = `
  <header class="nav"><div class="nav-in">
    <a class="mark" href="#/">${MARK}Fortran Deck</a>
    <nav class="nav-links" aria-label="Main">
      <a href="#questions" class="hide-s">Questions</a>
      <a href="#inside" class="hide-s">What's inside</a><a href="#/play" class="hide-s">Playground</a><a href="#/room" class="hide-s">Code Room</a><a href="#limits" class="btn ghost icon gauge" id="h-limits" aria-label="Limits" title="Limits">${gaugeSvg(null)}</a>
      <button class="btn ghost icon" id="h-sound" aria-label="Sound" aria-pressed="${sound.on}">${icon(sound.on ? 'Volume2' : 'VolumeX')}</button>
      <a class="btn primary" href="#/q/${firstOpen}"><span class="hide-s">Practice questions</span><span class="show-s">Practice</span></a>
    </nav>
  </div></header>
  <main id="main">
    <section class="hero"><div class="wrap hero-grid">
      <div class="hero-text">
        <h1>Punch it in. Run real Fortran.</h1>
        <p class="lede">Free AMTH 250 practice: write, run with gfortran, check every assignment answer.</p>
        <div class="acts">
          <a class="btn primary lg" href="#/q/${firstOpen}">${icon('Play', 18)}${started ? 'Continue with ' + label(firstOpen) : 'Start with question 1.1'}</a>
          <a class="btn lg" href="#/play">${icon('FlaskConical', 18)}Free playground</a>
        </div>
        <p class="meta">No sign-up. Works on phones too. Your work stays in this browser.</p>
        <div class="rate" id="rate">
          <span class="rate-q" id="rate-q">${store.get('myrate', 0) ? 'Your rating' : 'Rate Fortran Deck'}</span>
          <div class="stars" role="group" aria-labelledby="rate-q">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-s="${n}" aria-label="${n} star${n > 1 ? 's' : ''}" aria-pressed="${store.get('myrate', 0) === n}">${STAR}</button>`).join('')}</div>
          <span class="rate-avg" id="rate-avg" aria-live="polite"></span>
        </div>
      </div>
      <div class="deck-stage" id="deck" role="img" aria-label="A deck of punch cards holding the first lines of the solution to question 7.1. Each hole spells one character."></div>
      <pre class="hero-code" aria-label="Fortran code that draws the Mandelbrot set">${HERO_CODE}</pre>
    </div></section>

    <section class="sec" id="inside" aria-labelledby="in-h"><div class="wrap">
      <div class="sec-head"><h2 id="in-h">Three rooms, one goal</h2><p>The workbench is for the assignments. The playground is for trying things. The Code Room is for your own programs, as many files as you like. All run real gfortran.</p></div>
      <div class="rooms">
        <a class="room" href="#/q/${firstOpen}">
          <div class="room-top">${icon('ClipboardCheck', 20)}<h3>Workbench</h3><span class="tag">practice the exam</span></div>
          <ul>
            <li>${icon('BookOpen', 16)}All ${total} assignment questions, with the sheet's text</li>
            <li>${icon('Check', 16)}Check marks your answer and accepts other correct methods</li>
            <li>${icon('Image', 16)}A picture and a YouTube video for each method</li>
            <li>${icon('Lightbulb', 16)}Hints one at a time, then line-by-line help</li>
            <li>${icon('Languages', 16)}Explanations in English and Bangla</li>
          </ul>
          <span class="go">Open the workbench ${icon('ArrowRight', 16)}</span>
        </a>
        <a class="room" href="#/play">
          <div class="room-top">${icon('FlaskConical', 20)}<h3>Playground</h3><span class="tag">play and explore</span></div>
          <ul>
            <li>${icon('Play', 16)}Nine programs ready to run: a fractal, dice, pi, primes</li>
            <li>${icon('Pencil', 16)}Change any line and see what happens</li>
            <li>${icon('Keyboard', 16)}Type keyboard input when your program asks</li>
            <li>${icon('Share2', 16)}Share your program with a link</li>
            <li>${icon('FileText', 16)}A Fortran cheat sheet beside the code</li>
          </ul>
          <span class="go">Open the playground ${icon('ArrowRight', 16)}</span>
        </a>
        <a class="room" href="#/room">
          <div class="room-top">${icon('Braces', 20)}<h3>Code Room</h3><span class="tag">build anything</span></div>
          <ul>
            <li>${icon('Files', 16)}Many files in one program: modules, data, your main code</li>
            <li>${icon('Terminal', 16)}A terminal that shows the exact gfortran command and output</li>
            <li>${icon('CircleAlert', 16)}A problems list that jumps to each error</li>
            <li>${icon('Command', 16)}Ctrl+P to find any file or command, like VS Code</li>
            <li>${icon('Folder', 16)}Separate projects, all kept in this browser</li>
          </ul>
          <span class="go">Open the Code Room ${icon('ArrowRight', 16)}</span>
        </a>
      </div>
      <p class="also">${icon('Save', 16)}In the workbench and playground every run is saved, your work stays in this browser, and a key bar helps you type on a phone.</p>
    </div></section>

    <section class="sec" aria-labelledby="run-h"><div class="wrap">
      <div class="sec-head"><h2 id="run-h">One run, three machines</h2><p>Your code goes to gfortran 14 on Compiler Explorer and comes back with its screen output and every file it wrote.</p></div>
      <div class="run3">
        <article class="step"><span class="n">F9</span><h3>Punch</h3><p class="say">Type in an editor that knows Fortran and marks each compiler error on its line.</p><div class="vis"><pre class="mini">${esc(codeLines(sample).slice(0, 9).join('\n'))}</pre></div></article>
        <article class="step"><span class="n">read</span><h3>Read</h3><p class="say">Each line becomes a card, the way a 1960s reader saw it. Then the Graph tab draws any table your program prints.</p><div class="vis" id="card-vis"></div></article>
        <article class="step"><span class="n">print</span><h3>Print</h3><p class="say">Output comes back on printer paper. Check compares it with the sheet and explains any difference.</p><div class="vis" style="background:var(--surface-2)"><div class="paper" style="margin:12px;min-height:0;width:calc(100% - 24px)"><pre>${esc(p.expected[0].content.split('\n').slice(0, 9).join('\n'))}</pre></div></div></article>
      </div>
    </div></section>

    <section class="sec" id="questions" aria-labelledby="q-h"><div class="wrap">
      <div class="sec-head"><h2 id="q-h">Every assignment question</h2><p>Each one has the sheet's question, the logic in plain words, a line-by-line explanation in English and Bangla, and an answer check that accepts other correct methods.</p></div>
      <div class="assign">${groups().map(g => {
        const topics = [...new Set(g.list.map(x => Q[x.id] && Q[x.id].topic).filter(Boolean))].slice(0, 2).join(', ');
        const done = g.list.filter(x => prog[x.id] && prog[x.id].pass).length;
        return `<article class="as"><div class="as-top"><h3>Assignment ${g.a}</h3><span class="count">${done ? done + ' of ' : ''}${g.list.length}${done ? ' passed' : ' questions'}</span></div><p class="topic">${esc(topics)}</p>
        <ul>${g.list.map(x => { const s = prog[x.id]; return `<li><a href="#/q/${x.id}"><span class="qn">${label(x.id)}</span><span class="tt">${esc(Q[x.id] ? Q[x.id].t : x.source)}</span>${s ? `<span class="st ${s.pass ? '' : 'tried'}" title="${s.pass ? 'Passed' : 'Tried'}">${icon(s.pass ? 'Check' : 'CircleDashed', 16)}</span>` : ''}</a></li>`; }).join('')}</ul></article>`;
      }).join('')}</div>
    </div></section>

    <section class="sec" id="today" aria-labelledby="t-h"><div class="wrap">
      <div class="sec-head"><h2 id="t-h">Why learn a language from 1957?</h2><p>Fortran was the first popular high-level language. It still runs much of the world's heavy number crunching.</p></div>
      ${(() => { const TL = [['1957', 'FORTRAN', 'IBM 704, punch cards'], ['1977', 'FORTRAN 77', 'the classic'], ['1990', 'Fortran 90', 'arrays, modules'], ['2003', 'Fortran 2003', 'objects, C links'], ['2008', 'Fortran 2008', 'coarrays: parallel'], ['2023', 'Fortran 2023', 'still growing']];
        return `<ol class="tl-list" aria-label="Fortran timeline">${TL.map(([y, n, d]) => `<li><span class="yr">${y}</span><b>${n}</b><span>${d}</span></li>`).join('')}</ol>`; })()}
      <figure class="timeline" aria-hidden="true">
        <svg viewBox="0 0 1000 160" role="img" aria-label="Timeline: FORTRAN on the IBM 704 in 1957, FORTRAN 77, Fortran 90 with array syntax, Fortran 2003 with objects, Fortran 2008 coarrays, Fortran 2023.">
          <line x1="30" y1="70" x2="970" y2="70" class="tl"/>
          ${[[80, '1957', 'FORTRAN', 'IBM 704, punch cards'], [230, '1977', 'FORTRAN 77', 'the classic'], [400, '1990', 'Fortran 90', 'arrays, modules'], [570, '2003', 'Fortran 2003', 'objects, C links'], [740, '2008', 'Fortran 2008', 'coarrays: parallel'], [915, '2023', 'Fortran 2023', 'still growing']].map(([x, y, n, d], i) =>
            `<circle cx="${x}" cy="70" r="${i === 0 ? 9 : 6}" class="${i === 0 ? 'dot0' : 'dot'}"/><text x="${x}" y="40" class="yr">${y}</text><text x="${x}" y="104" class="nm">${n}</text><text x="${x}" y="130" class="ds">${d}</text>`).join('')}
        </svg>
      </figure>
      <div class="then-now">
        <figure><div class="tn-vis" id="card57"></div><figcaption><b>Then:</b> one line of code was one punched card, fed to the machine in a deck.</figcaption></figure>
        <figure><div class="tn-vis"><pre class="mini">real :: a(3,3), b(3,3), c(3,3)
call random_number(a)
b = transpose(a)
c = matmul(a, b)      ! whole matrices
print *, sum(c), maxval(c)</pre></div><figcaption><b>Now:</b> one line multiplies whole matrices, the same maths you write in AMTH 250.</figcaption></figure>
      </div>
      <div class="uses">
        <article class="use">${icon('CloudSun', 22)}<h3>Weather and climate</h3><p>Forecast models such as ECMWF's IFS and WRF are written mostly in Fortran.</p></article>
        <article class="use">${icon('Cpu', 22)}<h3>Supercomputers</h3><p>Fortran codes fill the world's biggest machines, for physics, chemistry and engineering.</p></article>
        <article class="use">${icon('Atom', 22)}<h3>Hidden in Python</h3><p>NumPy and SciPy call LAPACK and other libraries first written in Fortran.</p></article>
        <article class="use">${icon('Gauge', 22)}<h3>Built for speed</h3><p>Whole-array maths, decades of tested code, and compilers tuned for numbers.</p></article>
      </div>
      <p class="also">${icon('History', 16)}In 2024 Fortran came back into the TIOBE index top 10. What you learn in AMTH 250 is used by working scientists today.</p>
    </div></section>

    <section class="sec" aria-labelledby="k-h"><div class="wrap">
      <div class="sec-head"><h2 id="k-h">Keys for exam speed</h2><p>The same keys work everywhere in the workbench. On a phone, a row of Fortran keys (brackets, ::, do, print) sits above the keyboard instead.</p></div>
      <div class="keys">
        <div><span class="k"><kbd>F9</kbd></span>Run</div>
        <div><span class="k"><kbd>F8</kbd></span>Check against the sheet</div>
        <div><span class="k"><kbd>Ctrl</kbd><kbd>S</kbd></span>Save a version</div>
        <div><span class="k"><kbd>Ctrl</kbd><kbd>/</kbd></span>Comment a line</div>
        <div><span class="k"><kbd>Ctrl</kbd><kbd>F</kbd></span>Find</div>
        <div><span class="k"><kbd>Tab</kbd></span>Indent</div>
      </div>
    </div></section>

    <section class="sec" id="limits" aria-labelledby="l-h"><div class="wrap">
      <div class="sec-head"><h2 id="l-h">Limits</h2><p>Everything here is free, so a few things are shared or kept small.</p></div>
      <ul class="limits">
        <li>${icon('Sparkles', 18)}<div><b>AI review</b><p>A daily allowance shared by everyone, which resets at 2 pm Bangladesh time, and 20 reviews an hour per person. Add your own free key to keep going. Run and Check never need it.</p><p class="live" id="ai-left" aria-live="polite">Checking today’s allowance…</p>
          <details class="ownkey"><summary>Use your own free key</summary>
            <ol>
              <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and sign in with Google.</li>
              <li>Press Create API key and copy it.</li>
              <li>Press the button below and paste it.</li>
            </ol>
            <p>It is free, stays only in this browser, and your reviews then use your own daily allowance instead of the shared one.</p>
            <button class="btn sm" id="l-key" type="button">${icon('Sparkles', 14)}<span>${store.get('aikey', '') ? 'Change my key' : 'Add my free key'}</span></button>
          </details></div></li>
        <li>${icon('Cpu', 18)}<div><b>Compiler</b><p>Runs on Compiler Explorer, a free public service. If it says busy, wait a few seconds and try again. A run stops after about 20 seconds.</p></div></li>
        <li>${icon('Save', 18)}<div><b>Your work</b><p>Kept only in this browser. Clearing browser data deletes it, so download a backup from the workbench menu.</p></div></li>
        <li>${icon('ClipboardCheck', 18)}<div><b>Check</b><p>Compares your output and the parts of your code with the question. AI advice can be wrong; Check decides pass or fail.</p></div></li>
      </ul>
    </div></section>
  </main>
  <footer class="foot"><div class="wrap">
    <a class="mark" href="#/">${MARK}Fortran Deck</a>
    <a class="by" href="${AUTHOR_URL}"><img src="/jayanta.jpg" alt="" width="44" height="44" loading="lazy"><span><span>Made by <b>${AUTHOR}</b></span><small>Applied Mathematics, University of Dhaka</small></span></a>
    <nav aria-label="Links"><a href="${REPO}">Source on GitHub</a><a href="${LAB}">Code::Blocks style lab</a><a href="https://godbolt.org">Compiler Explorer</a></nav>
    <p>Programs compile and run on Compiler Explorer (godbolt.org) with gfortran 14.2. A run stops after about 20 seconds. Saves, progress and drafts stay in this browser; download a backup from the workbench menu to move them. Ask AI to review sends the question and your code to Google Gemini.</p>
  </div></footer>`;

  // the 2D card for the Read panel
  const cv = cardCanvas(codeLines(sample)[3] || 'program', 900);
  cv.setAttribute('aria-hidden', 'true');
  $('#card-vis').appendChild(cv);
  const c57 = cardCanvas("      PRINT 10, X", 900); c57.setAttribute('aria-hidden', 'true'); $('#card57').appendChild(c57);

  $('#h-sound').onclick = () => { sound.set(!sound.on); const b = $('#h-sound'); b.setAttribute('aria-pressed', sound.on); b.innerHTML = icon(sound.on ? 'Volume2' : 'VolumeX'); };

  // the 3D deck: WebGL when available, otherwise one flat card
  const host = $('#deck'), lines = codeLines(sample);
  const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
  typeCode($('.hero-code'));
  mountRating();
  $('#l-key').onclick = async () => {
    const k = await ask({ title: 'Your free AI key', text: 'Paste the key from aistudio.google.com/apikey. Leave it empty to remove it.', input: store.get('aikey', ''), ok: 'Save', allowEmpty: true });
    if (k == null) return;
    store.set('aikey', k.trim()); toast(k.trim() ? 'Key saved. Ask AI to review now uses your own allowance.' : 'Key removed');
    $('#l-key span').textContent = k.trim() ? 'Change my key' : 'Add my free key';
  };
  getUsage().then(u => {
    const g = $('#h-limits'), t = $('#ai-left'), f = left(u);
    if (g) { g.innerHTML = gaugeSvg(u); g.setAttribute('aria-label', 'Limits. AI review: ' + usageText(u)); g.title = usageText(u); }
    if (t) { t.textContent = usageText(u); t.dataset.level = f == null ? '' : f > 0.4 ? 'ok' : f > 0.15 ? 'low' : 'out'; }
  });
  if (gl) import('./deck3d.js').then(m => { if (document.body.contains(host)) deck = m.mountDeck(host, lines, { reduced: reduced() }); }).catch(() => flat());
  else flat();
  function flat() { host.innerHTML = '<div class="static"></div>'; host.firstChild.appendChild(cardCanvas(lines[0], 1180)); }
}

function route() {
  const h = location.hash;
  if (/^#\/room\b/.test(h)) {
    if (deck) { deck.destroy(); deck = null; }
    if (bench) { bench.destroy(); bench = null; }
    if (!room) room = mountRoom(app);
    return;
  }
  if (room) { room.destroy(); room = null; }
  const m = /^#\/(q\/(\w+)|play)/.exec(h);
  if (m) {
    if (deck) { deck.destroy(); deck = null; }
    const id = m[2] || 'play';
    if (bench) bench.open(id); else bench = mountBench(app, id);
    return;
  }
  if (h && !h.startsWith('#/') && !bench && $('.hero')) return;   // in-page anchor on the home page
  if (bench) { bench.destroy(); bench = null; }
  if (deck) { deck.destroy(); deck = null; }
  home();
  document.title = 'Fortran Deck: free Fortran practice with real gfortran';
  if (h.startsWith('#') && !h.startsWith('#/')) { const t = document.getElementById(h.slice(1)); t && t.scrollIntoView(); } else scrollTo(0, 0);
}
addEventListener('hashchange', route);
inject({ mode: import.meta.env.DEV ? 'development' : 'production' });   // visitor count, only visible to the owner in the Vercel dashboard
addEventListener('pointerdown', () => sound.unlock(), { once: true });
route();
