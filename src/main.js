import './styles.css';
import { inject } from '@vercel/analytics';
import content from './content.json';
import { mountBench, groups, MARK, Q, P, label, AUTHOR, AUTHOR_URL } from './bench.js';
import { cardCanvas } from './cards.js';
import { icon } from './icons.js';
import { sound } from './sound.js';
import * as store from './store.js';
import { esc, $, reduced } from './ui.js';

const app = document.getElementById('app');
const REPO = 'https://github.com/Jayantadatta/fortran-deck';
const LAB = 'https://fortran-practice-lab.vercel.app';
let bench = null, deck = null;

const codeLines = id => P[id].solution.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim() && !/^\s*!/.test(l));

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
      <a href="#/play" class="hide-s">Playground</a>
      <button class="btn ghost icon" id="h-sound" aria-label="Sound" aria-pressed="${sound.on}">${icon(sound.on ? 'Volume2' : 'VolumeX')}</button>
      <a class="btn primary" href="#/q/${firstOpen}">Open the workbench</a>
    </nav>
  </div></header>
  <main id="main">
    <section class="hero"><div class="wrap hero-grid">
      <div>
        <h1>Punch it in. Run real Fortran.</h1>
        <p class="lede">Free AMTH 250 practice: write, run with gfortran, check every assignment answer.</p>
        <div class="acts">
          <a class="btn primary lg" href="#/q/${firstOpen}">${icon('Play', 18)}${started ? 'Continue with ' + label(firstOpen) : 'Start with question 1.1'}</a>
          <a class="btn lg" href="#/play">${icon('FlaskConical', 18)}Open the playground</a>
        </div>
        <p class="meta">No sign-up. Works on phones too. Your work stays in this browser.</p>
        ${started ? `<div class="progress" aria-label="Your progress"><span class="bar-t"><i style="width:${Math.round(passed / total * 100)}%"></i></span><span>${passed} of ${total} passed</span></div>` : ''}
      </div>
      <div class="deck-stage" id="deck" role="img" aria-label="A deck of punch cards holding the first lines of the solution to question 7.1. Each hole spells one character."></div>
    </div></section>

    <section class="sec" aria-labelledby="run-h"><div class="wrap">
      <div class="sec-head"><h2 id="run-h">One run, three machines</h2><p>Your code goes to gfortran 14 on Compiler Explorer and comes back with its screen output and every file it wrote.</p></div>
      <div class="run3">
        <article class="step"><span class="n">F9</span><h3>Punch</h3><p class="say">Type in an editor that knows Fortran and marks each compiler error on its line.</p><div class="vis"><pre class="mini">${esc(codeLines(sample).slice(0, 9).join('\n'))}</pre></div></article>
        <article class="step"><span class="n">read</span><h3>Read</h3><p class="say">Each line becomes a card. Open the Deck tab to see your program the way a 1960s reader did.</p><div class="vis" id="card-vis"></div></article>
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
  </main>
  <footer class="foot"><div class="wrap">
    <a class="mark" href="#/">${MARK}Fortran Deck</a>
    <p class="by">Made by <a href="${AUTHOR_URL}">${AUTHOR}</a></p>
    <nav aria-label="Links"><a href="${REPO}">Source on GitHub</a><a href="${LAB}">Code::Blocks style lab</a><a href="https://godbolt.org">Compiler Explorer</a></nav>
    <p>Programs compile and run on Compiler Explorer (godbolt.org) with gfortran 14.2. A run stops after about 20 seconds. Saves, progress and drafts stay in this browser; download a backup from the workbench menu to move them.</p>
  </div></footer>`;

  // the 2D card for the Read panel
  const cv = cardCanvas(codeLines(sample)[3] || 'program', 900);
  cv.setAttribute('aria-hidden', 'true');
  $('#card-vis').appendChild(cv);

  $('#h-sound').onclick = () => { sound.set(!sound.on); const b = $('#h-sound'); b.setAttribute('aria-pressed', sound.on); b.innerHTML = icon(sound.on ? 'Volume2' : 'VolumeX'); };

  // the 3D deck: WebGL when available, otherwise one flat card
  const host = $('#deck'), lines = codeLines(sample);
  const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
  if (gl) import('./deck3d.js').then(m => { if (document.body.contains(host)) deck = m.mountDeck(host, lines, { reduced: reduced() }); }).catch(() => flat());
  else flat();
  function flat() { host.innerHTML = '<div class="static"></div>'; host.firstChild.appendChild(cardCanvas(lines[0], 1180)); }
}

function route() {
  const h = location.hash;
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
