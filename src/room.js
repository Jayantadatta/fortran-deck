// Playground: a small VS Code-style workspace for any Fortran program.
// Projects of many files, tabs, a terminal, problems, keyboard input, a graph of the output,
// saved versions, share links, a cheat sheet and a command palette.
// Every .f90 file of a project is compiled together (modules first), so programs can be split into files.
import './room.css';
import { createEditor } from './editor.js';
import { run, hint } from './compiler.js';
import { EXAMPLES, shareUrl, readShared } from './examples.js';
import { renderGraph } from './graph.js';
import { makePdf } from './pdf.js';
import { PLAY } from './bench.js';
import content from './content.json';
import { icon } from './icons.js';
import { sound } from './sound.js';
import * as store from './store.js';
import { esc, $, $$, ask, toast, reduced } from './ui.js';

const SRC = /\.(f90|f95|f03|f08)$/i;
const SAFE = /^[\w.\-]{1,60}$/;
const isSrc = n => SRC.test(n);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const STARTER = {
  'main.f90': `! Welcome to the Playground.
! Every .f90 file here is compiled together, so this program can use
! the module in stats.f90 and read marks.txt. Press F9 or Ctrl+Enter to run.
program marks
    use stats
    implicit none
    real :: x(100)
    integer :: n, ios

    open(10, file='marks.txt', status='old')
    n = 0
    do
        read(10, *, iostat=ios) x(n+1)
        if (ios /= 0) exit
        n = n + 1
    end do
    close(10)

    print '(a, i0, a)', 'Read ', n, ' marks from marks.txt'
    print '(a, f6.2)', 'Mean:      ', mean(x(1:n))
    print '(a, f6.2)', 'Std. dev.: ', stdev(x(1:n))
end program marks
`,
  'stats.f90': `module stats
    implicit none
contains
    real function mean(x)
        real, intent(in) :: x(:)
        mean = sum(x) / size(x)
    end function mean

    real function stdev(x)
        real, intent(in) :: x(:)
        stdev = sqrt(sum((x - mean(x))**2) / (size(x) - 1))
    end function stdev
end module stats
`,
  'marks.txt': '72\n85\n64\n91\n58\n77\n88\n69\n',
};
const newProject = (name, files, stdin = '') => {
  const order = Object.keys(files);
  const main = order.find(n => /^\s*program\b/im.test(files[n])) || order[0];
  return { id: uid(), name, files: { ...files }, order, open: [main], active: main, stdin, at: Date.now() };
};
function load() {
  let s = store.get('room', null);
  if (!(s && s.projects && s.projects[s.current])) {
    const p = newProject('My first project', { 'main.f90': '' });
    s = { projects: { [p.id]: p }, current: p.id, side: 260, panel: 0.36, sideOpen: true, panelOpen: true };
  }
  // the old sample project, never edited, becomes a blank page
  for (const p of Object.values(s.projects)) if (p.order.length === 3 && Object.keys(STARTER).every(n => p.files[n] === STARTER[n] || (n === 'main.f90' && p.files[n] === STARTER[n].replace('! Welcome to the Playground.', '! Welcome to the Code Room.')))) {
    p.files = { 'main.f90': '' }; p.order = ['main.f90']; p.open = ['main.f90']; p.active = 'main.f90';
  }
  // projects made before the rename still greet with the old name
  for (const p of Object.values(s.projects)) for (const n of p.order) if (typeof p.files[n] === 'string' && p.files[n].startsWith('! Welcome to the Code Room.')) p.files[n] = p.files[n].replace('! Welcome to the Code Room.', '! Welcome to the Playground.');
  // once: bring over code from the old single-file playground, with its saved versions
  if (!s.migrated) {
    s.migrated = true;
    const d = store.get('draft:play', null);
    if (d && d.code && d.code.trim() && d.code.trim() !== PLAY.trim()) {
      const p = newProject('My playground code', { 'main.f90': d.code, ...(d.files || {}) }, d.stdin || '');
      s.projects[p.id] = p; s.current = p.id;
      const old = store.saves('play');
      if (old.length) store.set('saves:room:' + p.id, old.map(v => ({ ...v, files: { 'main.f90': v.code } })));
      s.moved = true;
    }
    store.set('room', s);
  }
  return s;
}

// all source files as one program: modules before the files that use them, the main program last
function combine(p) {
  const srcs = p.order.filter(isSrc);
  const defs = {}, uses = {};
  for (const n of srcs) {
    const t = p.files[n];
    for (const m of t.matchAll(/^\s*module\s+(?!procedure\b)(\w+)\s*(?:!.*)?$/gim)) defs[m[1].toLowerCase()] = n;
    uses[n] = [...t.matchAll(/^\s*use\s*(?:,\s*\w+\s*::)?\s*(\w+)/gim)].map(m => m[1].toLowerCase());
  }
  const out = [], seen = new Set(), busy = new Set();
  const visit = n => {
    if (seen.has(n) || busy.has(n)) return; busy.add(n);
    for (const u of uses[n]) if (defs[u] && defs[u] !== n) visit(defs[u]);
    busy.delete(n); seen.add(n); out.push(n);
  };
  srcs.filter(n => !/^\s*program\b/im.test(p.files[n])).forEach(visit);
  srcs.forEach(visit);
  const progs = srcs.filter(n => /^\s*program\b/im.test(p.files[n]));
  const segs = []; let line = 1, text = '';
  for (const n of out) {
    const t = p.files[n].replace(/\r\n/g, '\n').replace(/\s*$/, '\n');
    const k = t.split('\n').length - 1;
    segs.push({ name: n, start: line, n: k }); line += k; text += t;
  }
  return { text, segs, files: out, progs };
}
const where = (segs, L) => { const s = segs.find(x => L >= x.start && L < x.start + x.n); return s ? { file: s.name, line: L - s.start + 1 } : { file: '', line: 0 }; };

const when = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Date(t).toLocaleDateString(); };
// a .zip of the project's files (stored, not compressed), so every file downloads in one go
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const hdr = (n, f) => { const v = new DataView(new ArrayBuffer(n)); f(v); return new Uint8Array(v.buffer); };
  for (const [name, text] of files) {
    const nm = enc.encode(name), d = enc.encode(text), c = crc32(d);
    const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, nm.length, true); };
    parts.push(hdr(30, v => { v.setUint32(0, 0x04034b50, true); common(v, 4); }), nm, d);
    cen.push(hdr(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, off, true); }), nm);
    off += 30 + nm.length + d.length;
  }
  const size = cen.reduce((s, x) => s + x.length, 0);
  const end = hdr(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, off, true); });
  return new Blob([...parts, ...cen, end], { type: 'application/zip' });
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const KEYS = [['Tab', '    '], ['(', '(|)'], [')', ')'], ['*', '*'], ['=', ' = '], ['::', ' :: '], ["'", "'|'"], [',', ', '], ['+', ' + '], ['-', ' - '], ['/', '/'], ['**', '**'], ['do', 'do i = 1, |\nend do'], ['print', "print *, |"]];

export function mountRoom(app) {
  const S = load();
  let P = S.projects[S.current];
  const small = matchMedia('(max-width: 860px)');
  const eds = new Map();            // file name -> { ed, host, ref }
  let last = null, busy = false, saveT = 0, palette = null, sideTab = 'files';
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { P.at = Date.now(); store.set('room', S); setStat('saved', 'Saved'); }, 400); setStat('saved', 'Saving'); };
  const saveNow = () => { clearTimeout(saveT); P.at = Date.now(); store.set('room', S); setStat('saved', 'Saved'); };

  document.title = 'Playground · Fortran Deck';
  app.innerHTML = `
  <div class="room-app" id="room" data-side="${S.sideOpen ? 'open' : 'closed'}" data-panel="${S.panelOpen ? 'open' : 'closed'}" style="--side:${S.side}px;--panel:${S.panel}">
    <header class="rm-title">
      <a class="rm-back btn ghost icon" href="#/" aria-label="Back to Fortran Deck" title="Back to Fortran Deck">${icon('ArrowLeft', 18)}</a>
      <button class="btn ghost icon" id="rm-side" aria-label="Show files" aria-pressed="${S.sideOpen}" title="Files (Ctrl+B)">${icon('PanelLeft', 18)}</button>
      <button class="rm-proj" id="rm-proj" title="Switch project"><span class="rm-room">Playground</span><span class="rm-sep">/</span><b id="rm-pname"></b>${icon('ChevronDown', 14)}</button>
      <button class="rm-cmd" id="rm-cmd" title="Command palette (Ctrl+Shift+P)">${icon('Search', 15)}<span>Search files and commands</span><kbd>Ctrl</kbd><kbd>P</kbd></button>
      <div class="rm-acts">
        <button class="btn ghost icon" id="rm-sound" aria-label="Sound" aria-pressed="${sound.on}" title="Sound">${icon(sound.on ? 'Volume2' : 'VolumeX', 18)}</button>
        <button class="btn ghost icon" id="rm-panelbtn" aria-label="Show terminal" aria-pressed="${S.panelOpen}" title="Terminal (Ctrl+J)">${icon('PanelBottom', 18)}</button>
        <button class="btn primary" id="rm-run" title="Run (F9 or Ctrl+Enter)">${icon('Play', 16)}<span>Run</span><span class="key">F9</span></button>
      </div>
      <div class="rm-progress" aria-hidden="true"></div>
    </header>
    <aside class="rm-side" id="rm-sidebar" aria-label="Project">
      <div class="rm-stabs" role="tablist">
        <button role="tab" data-st="files" aria-selected="true" aria-label="Files" title="Files">${icon('Files', 16)}<span class="lbl">Files</span></button>
        <button role="tab" data-st="projects" aria-selected="false" aria-label="Projects" title="Projects">${icon('Folder', 16)}<span class="lbl">Projects</span></button>
        <button role="tab" data-st="examples" aria-selected="false" aria-label="Examples" title="Examples">${icon('FlaskConical', 16)}<span class="lbl">Examples</span></button>
        <button role="tab" data-st="saves" aria-selected="false" aria-label="Saves" title="Saved versions">${icon('History', 16)}<span class="lbl">Saves</span></button>
        <button role="tab" data-st="sheet" aria-selected="false" aria-label="Cheat sheet" title="Cheat sheet">${icon('BookOpen', 16)}<span class="lbl">Sheet</span></button>
      </div>
      <div class="rm-sbody" id="rm-sbody"></div>
    </aside>
    <div class="rm-sizer v" id="rm-vs" aria-hidden="true"></div>
    <main class="rm-main" id="main">
      <div class="rm-tabs" id="rm-tabs" role="tablist" aria-label="Open files"></div>
      <div class="rm-eds" id="rm-eds"></div>
      <div class="rm-empty" id="rm-empty" hidden><div>${icon('Braces', 28)}<p>No file open</p><span><kbd>Ctrl</kbd><kbd>P</kbd> to open a file</span></div></div>
      <div class="keybar rm-keybar" id="rm-keys" role="toolbar" aria-label="Fortran symbols">${KEYS.map(([k, t]) => `<button type="button" data-ins="${esc(t)}">${esc(k)}</button>`).join('')}</div>
    </main>
    <div class="rm-sizer h" id="rm-hs" aria-hidden="true"><span class="grip"></span></div>
    <section class="rm-panel" id="rm-panel" aria-label="Terminal and problems">
      <div class="rm-ptabs" role="tablist">
        <button role="tab" data-pt="term" aria-selected="true">${icon('Terminal', 15)}<span class="lg">Terminal</span><span class="sm">Output</span></button>
        <button role="tab" data-pt="prob" aria-selected="false">${icon('CircleAlert', 15)}Problems <span class="rm-badge" id="rm-pcount" hidden></span></button>
        <button role="tab" data-pt="input" aria-selected="false">${icon('Keyboard', 15)}Input</button>
        <button role="tab" data-pt="graph" aria-selected="false">${icon('ChartLine', 15)}Graph</button>
        <button role="tab" data-pt="out" aria-selected="false">${icon('FileText', 15)}<span class="lg">Files written</span><span class="sm">Files</span> <span class="rm-badge" id="rm-ocount" hidden></span></button>
        <button class="btn ghost icon sm rm-clear" id="rm-copy" aria-label="Copy output" title="Copy output">${icon('Copy', 15)}</button>
        <button class="btn ghost icon sm" id="rm-clear" aria-label="Clear terminal" title="Clear terminal">${icon('Eraser', 15)}</button>
      </div>
      <div class="rm-pbody">
        <div class="rm-term" data-pv="term" id="rm-term" tabindex="0" aria-live="polite"></div>
        <div class="rm-prob" data-pv="prob" id="rm-prob" hidden></div>
        <div class="rm-input" data-pv="input" hidden>
          <label for="rm-stdin">Keyboard input for read(*,*). Type everything the program will ask for, one answer per line.</label>
          <textarea id="rm-stdin" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="For example:&#10;5&#10;1 2 3 4 5"></textarea>
        </div>
        <div class="rm-out" data-pv="out" id="rm-out" hidden></div>
        <div class="rm-graph" data-pv="graph" id="rm-graph" hidden></div>
      </div>
    </section>
    <footer class="rm-status" id="rm-status">
      <span class="st-c">${icon('Cpu', 13)}<span id="st-cc">gfortran 14</span></span>
      <span id="st-files"></span>
      <span class="grow"></span>
      <span id="st-pos">Ln 1, Col 1</span>
      <span class="hide-s">Spaces: 4</span>
      <span id="st-lang">Fortran</span>
      <span id="st-saved">Saved</span>
    </footer>
    <div class="rm-scrim" id="rm-scrim" aria-hidden="true"></div>
  </div>`;

  const R = $('#room');
  const setStat = (k, v) => { const e = $('#st-' + k); if (e) e.textContent = v; };

  // ---------------- editors and tabs
  function editorFor(name) {
    if (eds.has(name)) return eds.get(name);
    const host = document.createElement('div'); host.className = 'rm-ed'; host.hidden = true;
    $('#rm-eds').appendChild(host);
    const ref = { name };
    const ed = createEditor(host, {
      doc: P.files[name] ?? '',
      onChange: v => { P.files[ref.name] = v; save(); },
      onRun: () => doRun(), onCheck: () => doRun(),
      onSave: () => { saveNow(); sound.save(); toast('Saved in this browser'); },
    });
    const pos = () => { const st = ed.view.state, h = st.selection.main.head, l = st.doc.lineAt(h); setStat('pos', `Ln ${l.number}, Col ${h - l.from + 1}`); };
    host.addEventListener('keyup', pos); host.addEventListener('pointerup', pos); host.addEventListener('focusin', pos);
    const e = { ed, host, ref, pos };
    eds.set(name, e);
    return e;
  }
  function show(name) {
    if (!(name in P.files)) return;
    if (!P.open.includes(name)) P.open.push(name);
    P.active = name;
    for (const [n, e] of eds) e.host.hidden = n !== name;
    const e = editorFor(name); e.host.hidden = false;
    if (last) marks();
    setStat('lang', isSrc(name) ? 'Fortran' : 'Plain text'); e.pos();
    drawTabs(); drawSide(); save();
    return e;
  }
  function closeTab(name) {
    const i = P.open.indexOf(name); if (i < 0) return;
    P.open.splice(i, 1);
    const e = eds.get(name); if (e) { e.ed.view.destroy(); e.host.remove(); eds.delete(name); }
    if (P.active === name) P.active = P.open[Math.min(i, P.open.length - 1)] || null;
    if (P.active) show(P.active); else { drawTabs(); drawSide(); save(); }
  }
  function drawTabs() {
    const t = $('#rm-tabs');
    t.innerHTML = P.open.map(n => `<div class="rm-tab ${n === P.active ? 'on' : ''}" role="tab" aria-selected="${n === P.active}" data-f="${esc(n)}"><button class="rm-tname" data-open="${esc(n)}">${fileIcon(n)}<span>${esc(n)}</span></button><button class="rm-tx" data-close="${esc(n)}" aria-label="Close ${esc(n)}">${icon('X', 13)}</button></div>`).join('');
    $('#rm-empty').hidden = !!P.active;
    const on = $('.rm-tab.on', t); on && on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const fileIcon = n => `<span class="fi ${isSrc(n) ? 'src' : 'dat'}">${icon(isSrc(n) ? 'FileCode' : 'FileText', 15)}</span>`;
  const active = () => P.active && eds.get(P.active);

  // ---------------- sidebar
  function drawSide() {
    $('#rm-pname').textContent = P.name;
    $$('.rm-stabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.st === sideTab));
    const b = $('#rm-sbody');
    const errs = {};
    if (last) for (const e of last.errors) if (e.file) errs[e.file] = (errs[e.file] || 0) + 1;
    if (sideTab === 'files') {
      b.innerHTML = `<div class="rm-shead"><span>${esc(P.name)}</span><span class="acts">
          <button class="btn ghost icon sm" id="sf-new" aria-label="New file" title="New file">${icon('FilePlus', 16)}</button>
          <button class="btn ghost icon sm" id="sf-up" aria-label="Upload files" title="Upload files">${icon('Upload', 16)}</button>
          <span class="rm-dl"><button class="btn ghost icon sm" id="sf-down" aria-label="Download" aria-haspopup="menu" aria-expanded="false" title="Download">${icon('Download', 16)}</button>
            <span class="rm-dlmenu" id="sf-dlmenu" role="menu" hidden>
              <button role="menuitem" data-dl="file">${icon('FileCode', 15)}This file<small>${esc(P.active || '')}</small></button>
              <button role="menuitem" data-dl="zip">${icon('FileDown', 15)}All files<small>.zip</small></button>
              <button role="menuitem" data-dl="pdf">${icon('FileType', 15)}Code as PDF<small>.pdf</small></button>
            </span></span>
          <button class="btn ghost icon sm" id="sf-share" aria-label="Copy a share link" title="Copy a share link">${icon('Share2', 16)}</button></span></div>
        <ul class="rm-files">${P.order.map(n => `<li class="${n === P.active ? 'on' : ''}"><button class="rm-file" data-open="${esc(n)}">${fileIcon(n)}<span class="nm">${esc(n)}</span>${errs[n] ? `<span class="rm-err">${errs[n]}</span>` : ''}${!isSrc(n) ? '<span class="rm-kind">data</span>' : /^\s*module\b/im.test(P.files[n]) ? '<span class="rm-kind">module</span>' : /^\s*program\b/im.test(P.files[n]) ? '<span class="rm-kind main">main</span>' : ''}</button>
          <span class="fa"><button class="btn ghost icon sm" data-ren="${esc(n)}" aria-label="Rename ${esc(n)}" title="Rename">${icon('Pencil', 14)}</button><button class="btn ghost icon sm" data-del="${esc(n)}" aria-label="Delete ${esc(n)}" title="Delete">${icon('Trash2', 14)}</button></span></li>`).join('')}</ul>
        <p class="rm-tip">All <b>.f90</b> files are compiled together, modules first. Other files, such as <b>.txt</b>, are data your program can open.</p>
        <input type="file" id="sf-file" multiple hidden>`;
      $('#sf-share').onclick = share;  $('#sf-new').onclick = newFile; $('#sf-up').onclick = () => $('#sf-file').click(); $('#sf-down').onclick = e => { e.stopPropagation(); const m = $('#sf-dlmenu'); m.hidden = !m.hidden; $('#sf-down').setAttribute('aria-expanded', !m.hidden); };
      $('#sf-file').onchange = e => upload(e.target.files);
    } else if (sideTab === 'projects') {
      const list = Object.values(S.projects).sort((a, b) => b.at - a.at);
      b.innerHTML = `<div class="rm-shead"><span>Projects</span><span class="acts"><button class="btn ghost icon sm" id="sp-new" aria-label="New project" title="New project">${icon('FolderPlus', 16)}</button></span></div>
        <ul class="rm-files">${list.map(p => `<li class="${p.id === P.id ? 'on' : ''}"><button class="rm-file" data-proj="${p.id}">${icon('Folder', 15)}<span class="nm">${esc(p.name)}</span><span class="rm-kind">${p.order.length} file${p.order.length > 1 ? 's' : ''}</span></button>
          <span class="fa"><button class="btn ghost icon sm" data-pren="${p.id}" aria-label="Rename project ${esc(p.name)}" title="Rename">${icon('Pencil', 14)}</button>${list.length > 1 ? `<button class="btn ghost icon sm" data-pdel="${p.id}" aria-label="Delete project ${esc(p.name)}" title="Delete">${icon('Trash2', 14)}</button>` : ''}</span></li>`).join('')}</ul>
        <p class="rm-tip">Each project is a separate program with its own files. Everything stays in this browser.</p>`;
      $('#sp-new').onclick = newProj;
    } else if (sideTab === 'saves') {
      const list = store.saves(saveKey());
      b.innerHTML = `<div class="rm-shead"><span>Saved versions</span><span class="acts"><button class="btn ghost icon sm" id="sv-new" aria-label="Save a version" title="Save a version">${icon('Save', 16)}</button></span></div>
        ${list.length ? `<ul class="rm-saves">${list.map(v => `<li><div class="sv-h"><b>${esc(v.label)}</b><time>${when(v.at)}</time></div><span class="sv-f">${Object.keys(v.files || {}).length} file${Object.keys(v.files || {}).length === 1 ? '' : 's'}</span>
          <span class="sv-a"><button class="btn sm" data-svload="${v.id}">${icon('RotateCcw', 14)}Restore</button><button class="btn ghost icon sm" data-svdel="${v.id}" aria-label="Delete ${esc(v.label)}" title="Delete">${icon('Trash2', 14)}</button></span></li>`).join('')}</ul>`
        : '<p class="rm-tip">Nothing saved yet.</p>'}
        <p class="rm-tip">Every run is saved here when the code changed. Press the save button to keep a named version. Restoring first saves what you have now.</p>`;
      $('#sv-new').onclick = saveVersion;
    } else if (sideTab === 'sheet') {
      b.innerHTML = `<div class="doc rm-sheet"><h2>Cheat sheet</h2>${content.cheatsheet}</div>`;
    } else {
      b.innerHTML = `<div class="rm-shead"><span>Examples</span></div>
        <ul class="rm-ex">${EXAMPLES.map(x => `<li><button data-ex="${x.id}"><b>${esc(x.t)}</b><span>${esc(x.say)}</span></button></li>`).join('')}</ul>
        <p class="rm-tip">An example opens as a new project, so your own work is never replaced.</p>`;
    }
    const n = P.order.length, src = P.order.filter(isSrc).length;
    setStat('files', `${src} source, ${n - src} data`);
  }

  // ---------------- file and project actions
  const validName = n => SAFE.test(n) ? '' : 'Use letters, numbers, dots, dashes or underscores, with no spaces.';
  async function newFile() {
    const n = await ask({ title: 'New file', text: 'Name it with .f90 for Fortran code, or .txt for data your program reads.', input: P.order.includes('module.f90') ? 'data.txt' : 'module.f90', ok: 'Create' });
    if (!n) return;
    if (validName(n)) return toast(validName(n));
    if (n in P.files) return toast('A file with that name already exists');
    const mod = n.replace(/\.\w+$/, '').replace(/\W/g, '_');
    P.files[n] = isSrc(n) ? `module ${mod}\n    implicit none\ncontains\n\nend module ${mod}\n` : '';
    P.order.push(n); sound.click(); show(n); active().ed.focus();
  }
  async function renameFile(o) {
    const n = await ask({ title: 'Rename file', input: o, ok: 'Rename' });
    if (!n || n === o) return;
    if (validName(n)) return toast(validName(n));
    if (n in P.files) return toast('A file with that name already exists');
    P.files[n] = P.files[o]; delete P.files[o];
    P.order[P.order.indexOf(o)] = n;
    const i = P.open.indexOf(o); if (i >= 0) P.open[i] = n;
    if (P.active === o) P.active = n;
    const e = eds.get(o); if (e) { eds.delete(o); e.ref.name = n; eds.set(n, e); }
    drawTabs(); drawSide(); save();
  }
  async function deleteFile(n) {
    if (P.order.length < 2) return toast('A project needs at least one file');
    const ok = await ask({ title: `Delete ${n}?`, text: 'This cannot be undone.', ok: 'Delete' });
    if (!ok) return;
    closeTab(n); delete P.files[n]; P.order = P.order.filter(x => x !== n);
    drawSide(); save(); sound.click();
  }
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function downloadFile() {
    if (!P.active) return;
    saveBlob(new Blob([P.files[P.active]], { type: 'text/plain' }), P.active); toast('Downloaded ' + P.active);
  }
  function downloadPdf() {
    const c = combine(P), data = P.order.filter(n => !isSrc(n));
    const files = [...c.files, ...P.order.filter(n => isSrc(n) && !c.files.includes(n)), ...data];
    const sections = files.map(n => ({ heading: n, text: P.files[n] || '(empty)', numbers: true }));
    if ((P.stdin || '').trim()) sections.push({ heading: 'Keyboard input', text: P.stdin, numbers: false });
    if (last && last.ok && last.stdout.trim()) sections.push({ heading: 'Output of the last run', text: last.stdout, numbers: false });
    const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const blob = makePdf({ title: P.name, sub: `${day} - ${files.length} file${files.length > 1 ? 's' : ''} - gfortran`, sections });
    const name = (P.name.replace(/[^\w.\-]+/g, '-').replace(/^-+|-+$/g, '') || 'project') + '.pdf';
    saveBlob(blob, name); toast('Downloaded ' + name + (last && last.ok ? ', with the last output' : '. Run first to include the output.'));
  }
  function downloadAll() {
    if (P.order.length === 1) return downloadFile();
    const name = (P.name.replace(/[^\w.\-]+/g, '-').replace(/^-+|-+$/g, '') || 'project') + '.zip';
    saveBlob(zip(P.order.map(n => [n, P.files[n]])), name); toast(`Downloaded ${name} with ${P.order.length} files`);
  }
  async function upload(list) {
    let n = 0;
    for (const f of list) {
      const name = f.name.replace(/[^\w.\-]/g, '_').slice(0, 60);
      if (f.size > 300e3) { toast(name + ' is larger than 300 KB'); continue; }
      P.files[name] = (await f.text()).replace(/\r\n/g, '\n');
      if (!P.order.includes(name)) P.order.push(name);
      const e = eds.get(name); if (e) e.ed.value = P.files[name];
      n++;
    }
    if (n) { toast(`Added ${n} file${n > 1 ? 's' : ''}`); show(P.order[P.order.length - 1]); }
  }
  function openProject(id) {
    if (!S.projects[id] || id === P.id) return;
    for (const e of eds.values()) { e.ed.view.destroy(); e.host.remove(); }
    eds.clear(); last = null;
    S.current = id; P = S.projects[id];
    $('#rm-stdin').value = P.stdin || '';
    drawProblems(); drawOutputs(); term(`<div class="t-dim">Opened project ${esc(P.name)}. Press F9 to run.</div>`);
    if (P.active) show(P.active); else { drawTabs(); drawSide(); }
    sound.whoosh(); save();
  }
  async function newProj() {
    const n = await ask({ title: 'New project', text: 'A project is one program with its own files.', input: 'Untitled', ok: 'Create' });
    if (!n) return;
    const p = newProject(n, { 'main.f90': '' });
    S.projects[p.id] = p; sideTab = 'files'; openProject(p.id);
  }
  function openExample(id) {
    const x = EXAMPLES.find(e => e.id === id); if (!x) return;
    const p = newProject(x.t, { [x.id + '.f90']: x.code }, x.stdin || '');
    S.projects[p.id] = p; sideTab = 'files'; openProject(p.id);
    if (x.stdin) toast('This example reads keyboard input. See the Input tab.');
    if (matchMedia('(max-width: 860px)').matches) toggleSide(false);
  }
  async function renameProj(id) {
    const p = S.projects[id]; const n = await ask({ title: 'Rename project', input: p.name, ok: 'Rename' });
    if (!n) return; p.name = n; drawSide(); save();
  }
  async function deleteProj(id) {
    const p = S.projects[id];
    if (!(await ask({ title: `Delete ${p.name}?`, text: `Its ${p.order.length} file${p.order.length > 1 ? 's' : ''} will be removed from this browser. This cannot be undone.`, ok: 'Delete' }))) return;
    delete S.projects[id];
    if (id === P.id) { const next = Object.values(S.projects).sort((a, b) => b.at - a.at)[0]; P = { id: null }; openProject(next.id); }
    else { drawSide(); save(); }
  }

  // ---------------- saved versions and share links
  const saveKey = () => 'room:' + P.id;
  const snap = () => ({ files: { ...P.files }, order: [...P.order], stdin: P.stdin || '' });
  function autoSave(label) {
    const top = store.saves(saveKey())[0], s = snap();
    if (top && same(top.files, s.files) && (top.stdin || '') === s.stdin) return;
    store.addSave(saveKey(), { label, ...s, auto: true });
  }
  async function saveVersion() {
    const n = await ask({ title: 'Save a version', text: 'Give it a name you will recognise later.', input: 'Version ' + (store.saves(saveKey()).filter(v => !v.auto).length + 1), ok: 'Save' });
    if (!n) return;
    store.addSave(saveKey(), { label: n, ...snap() }); sound.save(); toast('Version saved'); if (sideTab === 'saves') drawSide();
  }
  function reload() {
    for (const e of eds.values()) { e.ed.view.destroy(); e.host.remove(); }
    eds.clear(); last = null;
    P.open = P.open.filter(n => n in P.files); if (!P.open.length && P.order.length) P.open = [P.order.find(n => /^\s*program\b/im.test(P.files[n])) || P.order[0]];
    if (!(P.active in P.files)) P.active = P.open[0] || null;
    $('#rm-stdin').value = P.stdin || '';
    drawProblems(); drawOutputs();
    if (P.active) show(P.active); else { drawTabs(); drawSide(); }
  }
  async function restore(sid) {
    const v = store.saves(saveKey()).find(x => x.id === sid); if (!v) return;
    autoSave('Before restoring ' + v.label);
    P.files = { ...v.files }; P.order = v.order ? v.order.filter(n => n in v.files) : Object.keys(v.files);
    if (v.stdin != null) P.stdin = v.stdin;
    reload(); save(); sound.whoosh(); toast('Restored ' + v.label);
  }
  async function delSave(sid) {
    if (!(await ask({ title: 'Delete this version?', ok: 'Delete' }))) return;
    store.editSave(saveKey(), sid, () => null); drawSide();
  }
  async function share() {
    const c = combine(P);
    if (!c.text.trim()) return toast('There is no .f90 file to share');
    const url = shareUrl(c.text, P.stdin);
    if (url.length > 8000) return toast('This program is too long for a link. Download it instead.');
    const data = P.order.some(n => !isSrc(n));
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'My Fortran program', url });
      else { await navigator.clipboard.writeText(url); toast(data ? 'Link copied. Data files are not in the link, only the code.' : 'Link copied. Paste it to a friend.'); }
    } catch (e) { if (e && e.name !== 'AbortError') toast('Could not copy the link'); }
  }
  function openShared(hash) {
    const s = readShared(hash); if (!s) return false;
    const p = newProject('Shared program', { 'main.f90': s.code }, s.stdin);
    S.projects[p.id] = p; sideTab = 'files';
    if (P.id === p.id) reload(); else openProject(p.id);
    history.replaceState(null, '', '#/play');
    setTimeout(() => toast('Opened a shared program. Press Run.'), 300);
    return true;
  }
  function drawGraph() {
    const box = $('#rm-graph');
    if (!last || !last.ok) { box.innerHTML = '<p class="t-dim">Run your program, and any table of numbers it prints is drawn here as a graph.</p>'; return; }
    renderGraph(box, [...(last.outputs || []).map(o => ({ name: o.name, text: o.content })), { name: 'the screen', text: last.stdout || '' }], reduced());
  }

  // ---------------- panel: terminal, problems, input, outputs
  let ptab = 'term';
  function setPanel(t) {
    ptab = t;
    $$('.rm-ptabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.pt === t));
    $$('[data-pv]').forEach(v => { v.hidden = v.dataset.pv !== t; });
    if (t === 'graph') drawGraph();
    if (!S.panelOpen) togglePanel(true);
  }
  function term(html, animate = false) {
    const t = $('#rm-term'); t.innerHTML = html;
    if (animate && !reduced()) $$('.t-line', t).forEach((l, i) => { l.style.animationDelay = Math.min(i, 40) * 14 + 'ms'; l.classList.add('in'); });
    t.scrollTop = 0;
  }
  const lines = (s, cls) => esc(s.replace(/\s+$/, '')).split('\n').map(l => `<div class="t-line ${cls}">${l || ' '}</div>`).join('');
  function drawProblems() {
    const errs = last ? last.errors : [];
    const c = $('#rm-pcount'); c.hidden = !errs.length; c.textContent = errs.length;
    $('#rm-prob').innerHTML = !errs.length ? `<p class="t-dim">${last ? 'No problems found.' : 'Run the program to check it for problems.'}</p>`
      : `<ul>${errs.map((e, i) => `<li><button data-prob="${i}" class="${e.type}">${icon(e.type === 'warning' ? 'TriangleAlert' : 'CircleAlert', 15)}<span class="msg">${esc(e.msg)}${e.hint ? `<small>${esc(e.hint)}</small>` : ''}</span><span class="loc">${esc(e.file || 'program')}${e.line ? ':' + e.line : ''}</span></button></li>`).join('')}</ul>`;
  }
  function drawOutputs() {
    const o = last && last.outputs || [];
    const c = $('#rm-ocount'); c.hidden = !o.length; c.textContent = o.length;
    $('#rm-out').innerHTML = !o.length ? '<p class="t-dim">Files your program writes with open(...) and write(...) appear here.</p>'
      : o.map((f, i) => `<div class="rm-ofile"><div class="h">${icon('FileText', 15)}<b>${esc(f.name)}</b><button class="btn sm" data-keep="${i}">${icon('FilePlus', 14)}Add to project</button></div><pre>${esc(f.content.slice(0, 20000))}</pre></div>`).join('');
  }
  function marks() {
    for (const [n, e] of eds) e.ed.marks(last ? last.errors.filter(x => x.file === n) : []);
  }

  async function doRun() {
    if (busy) return;
    const c = combine(P);
    if (!c.text.trim()) return toast('Write some Fortran first, then press Run');
    if (c.progs.length > 1) {
      setPanel('term');
      term(`<div class="t-line t-err">${esc(c.progs.join(' and '))} each have a program block. A project can have only one.</div><div class="t-line t-dim">Move one of them to a new project, or turn it into a module.</div>`);
      sound.error(); return;
    }
    if (R.classList.contains('kb') && document.activeElement) document.activeElement.blur();
    autoSave('Run');
    busy = true; R.classList.add('running'); const btn = $('#rm-run'); btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true');
    setPanel('term');
    const cmd = `gfortran ${c.files.join(' ')} -o ${esc((P.order.find(n => /^\s*program\b/im.test(P.files[n] || '')) || 'main.f90').replace(/\.\w+$/, ''))}`;
    term(`<div class="t-line t-cmd"><span class="t-pr">$</span> ${esc(cmd)}</div><div class="t-line t-dim">Compiling on Compiler Explorer…</div>`);
    sound.reader(Math.min(30, c.text.split('\n').length));
    const files = {}; for (const n of P.order) if (!isSrc(n)) files[n] = P.files[n];
    let r;
    try { r = await run({ name: 'room.f90', source: c.text, files, stdin: P.stdin || '' }); }
    catch (e) {
      busy = false; R.classList.remove('running'); btn.classList.remove('busy'); btn.removeAttribute('aria-busy');
      term(`<div class="t-line t-cmd"><span class="t-pr">$</span> ${esc(cmd)}</div><div class="t-line t-err">${esc(e.message)}</div>`); sound.error(); return;
    }
    const remap = s => s.replace(/room\.f90:(\d+)/g, (m, L) => { const w = where(c.segs, +L); return w.file ? `${w.file}:${w.line}` : m; })
      .replace(/At line (\d+) of file room\.f90/g, (m, L) => { const w = where(c.segs, +L); return `At line ${w.line} of file ${w.file}`; })
      .replace(/^(\s*)(\d+)( \|)/gm, (m, sp, L, bar) => { const w = where(c.segs, +L); if (!w.file) return m; const s = String(w.line); return sp + ' '.repeat(Math.max(0, L.length - s.length)) + s + bar; });
    r.errors = r.errors.map(e => { const w = e.line ? where(c.segs, e.line) : { file: '', line: 0 }; return { ...e, file: w.file, line: w.line, hint: hint(e.msg) }; });
    last = r;
    const prog = cmd.split(' -o ')[1];
    let h = `<div class="t-line t-cmd"><span class="t-pr">$</span> ${esc(cmd)}</div>`;
    const log = remap(r.log);
    if (!r.ok) {
      h += lines(log || 'The compiler stopped with an error.', 't-err');
      h += `<div class="t-line t-foot bad">${icon('CircleAlert', 14)}Did not compile: ${r.errors.filter(e => e.type !== 'warning').length || 1} error${r.errors.filter(e => e.type !== 'warning').length > 1 ? 's' : ''}. Open Problems to jump to each line.</div>`;
      sound.error();
    } else {
      if (log) h += lines(log, 't-warn');
      h += `<div class="t-line t-cmd"><span class="t-pr">$</span> ./${esc(prog)}${P.stdin && P.stdin.trim() ? ' &lt; input' : ''}</div>`;
      h += r.stdout.trim() ? lines(r.stdout, 't-out') : '<div class="t-line t-dim">(the program printed nothing)</div>';
      const errText = remap(r.stderr).replace(/^\s+|\s+$/g, '');
      if (errText) h += lines(errText, 't-err');
      const good = r.code === 0 && !r.timedOut;
      h += `<div class="t-line t-foot ${good ? 'ok' : 'bad'}">${icon(good ? 'Check' : 'CircleAlert', 14)}${r.timedOut ? 'Stopped after the time limit' : 'Exit code ' + r.code} · ${(r.ms / 1000).toFixed(2)} s · ${esc(r.compiler)}${r.outputs.length ? ` · wrote ${r.outputs.length} file${r.outputs.length > 1 ? 's' : ''}` : ''}</div>`;
      if (/End of file/i.test(r.stderr) && !(P.stdin || '').trim()) h += `<div class="t-line t-dim">The program wanted keyboard input. Type it in the Input tab and run again.</div>`;
      good ? sound.pass() : sound.fail();
    }
    setStat('cc', r.compiler);
    term(h, true);
    marks(); drawProblems(); drawOutputs(); drawSide(); if (ptab === 'graph') drawGraph();
    busy = false; R.classList.remove('running'); btn.classList.remove('busy'); btn.removeAttribute('aria-busy');
  }

  function codeSize(step) {
    const v = Math.max(11, Math.min(22, store.get('size', innerWidth <= 760 ? 14 : 14.5) + step));
    store.set('size', v); document.documentElement.style.setProperty('--code-size', v + 'px'); if (step) toast('Code text ' + v + ' px');
  }
  // ---------------- command palette (Ctrl+P files, Ctrl+Shift+P commands)
  const COMMANDS = () => [
    ['Run program', 'F9', () => doRun()],
    ['New file', '', newFile], ['New project', '', newProj],
    ['Rename this file', '', () => P.active && renameFile(P.active)], ['Delete this file', '', () => P.active && deleteFile(P.active)],
    ['Save a version', '', saveVersion], ['Show saved versions', '', () => { sideTab = 'saves'; toggleSide(true); drawSide(); }],
    ['Copy a share link', '', share], ['Show the graph', '', () => setPanel('graph')],
    ['Open the cheat sheet', '', () => { sideTab = 'sheet'; toggleSide(true); drawSide(); }],
    ['Upload files', '', () => { sideTab = 'files'; drawSide(); $('#sf-file').click(); }], ['Download this file', '', downloadFile], ['Download all files (.zip)', '', downloadAll], ['Download as PDF', '', downloadPdf],
    ['Toggle file sidebar', 'Ctrl+B', () => toggleSide()], ['Toggle terminal', 'Ctrl+J', () => togglePanel()],
    ['Bigger code text', '', () => codeSize(1)], ['Smaller code text', '', () => codeSize(-1)],
    ['Show keyboard input', '', () => setPanel('input')], ['Show problems', '', () => setPanel('prob')], ['Clear terminal', '', () => term('')],
    [sound.on ? 'Turn sound off' : 'Turn sound on', '', () => $('#rm-sound').click()],
    ...Object.values(S.projects).filter(p => p.id !== P.id).map(p => ['Open project: ' + p.name, '', () => openProject(p.id)]),
    ...EXAMPLES.map(x => ['Open example: ' + x.t, '', () => openExample(x.id)]),
    ['Back to Fortran Deck', '', () => { location.hash = '#/'; }],
  ];
  function openPalette(mode) {
    if (palette) palette.remove();
    const d = document.createElement('div'); d.className = 'rm-pal'; palette = d;
    d.innerHTML = `<div class="rm-palbox" role="dialog" aria-label="Command palette"><div class="rm-palin">${icon('Search', 16)}<input id="pal-in" type="text" autocomplete="off" spellcheck="false" placeholder="${mode === 'cmd' ? 'Type a command' : 'Type a file name, or > for commands'}" value="${mode === 'cmd' ? '>' : ''}"></div><ul id="pal-list" role="listbox"></ul></div>`;
    R.appendChild(d);
    const inp = $('#pal-in', d), ul = $('#pal-list', d); let items = [], sel = 0;
    const paint = () => {
      const q = inp.value; const cmd = q.startsWith('>'); const k = (cmd ? q.slice(1) : q).trim().toLowerCase();
      const pool = cmd ? COMMANDS().map(([t, key, fn]) => ({ t, key, fn, ic: 'Command' })) : P.order.map(n => ({ t: n, key: isSrc(n) ? 'Fortran' : 'data', fn: () => show(n), ic: isSrc(n) ? 'FileCode' : 'FileText' }));
      items = pool.filter(x => !k || k.split(/\s+/).every(w => x.t.toLowerCase().includes(w))).slice(0, 40); sel = Math.min(sel, Math.max(0, items.length - 1));
      ul.innerHTML = items.length ? items.map((x, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}">${icon(x.ic, 15)}<span>${esc(x.t)}</span>${x.key ? `<kbd>${esc(x.key)}</kbd>` : ''}</li>`).join('') : '<li class="none">Nothing matches</li>';
      const on = $('[aria-selected=true]', ul); on && on.scrollIntoView({ block: 'nearest' });
    };
    const close = () => { d.remove(); palette = null; const a = active(); a && a.ed.focus(); };
    const pick = i => { const x = items[i]; if (!x) return; d.remove(); palette = null; sound.click(); x.fn(); };
    inp.oninput = () => { sel = 0; paint(); };
    inp.onkeydown = e => {
      if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); paint(); e.preventDefault(); }
      else if (e.key === 'Enter') { pick(sel); e.preventDefault(); }
      else if (e.key === 'Escape') { close(); e.preventDefault(); }
    };
    ul.onclick = e => { const li = e.target.closest('[data-i]'); if (li) pick(+li.dataset.i); };
    d.onpointerdown = e => { if (e.target === d) close(); };
    paint(); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  }

  // ---------------- layout: sidebar, panel, sizers
  const sideIsOpen = () => R.dataset.side === 'open';
  function toggleSide(on = !sideIsOpen()) {
    R.dataset.side = on ? 'open' : 'closed'; $('#rm-side').setAttribute('aria-pressed', on);
    if (!small.matches) { S.sideOpen = on; store.set('room', S); }       // the phone drawer does not change the desktop layout
  }
  function togglePanel(on = !S.panelOpen) { S.panelOpen = on; R.dataset.panel = on ? 'open' : 'closed'; $('#rm-panelbtn').setAttribute('aria-pressed', on); store.set('room', S); }
  function drag(el, onMove) {
    el.onpointerdown = e => {
      e.preventDefault(); el.setPointerCapture(e.pointerId); R.classList.add('dragging');
      el.onpointermove = ev => onMove(ev);
      el.onpointerup = () => { el.onpointermove = null; R.classList.remove('dragging'); store.set('room', S); };
    };
  }
  drag($('#rm-vs'), e => { S.side = Math.round(Math.min(480, Math.max(180, e.clientX - R.getBoundingClientRect().left - 0))); R.style.setProperty('--side', S.side + 'px'); });
  drag($('#rm-hs'), e => { const b = R.getBoundingClientRect(); S.panel = Math.min(0.75, Math.max(0.14, (b.bottom - 26 - e.clientY) / (b.height - 26 - 48))); R.style.setProperty('--panel', S.panel); });
  // phones: follow the visible area so the on-screen keyboard never covers the editor or the key bar
  const vv = window.visualViewport;
  let tall = 0, wide = 0;
  const fit = () => {
    if (!vv) return;
    if (innerWidth !== wide) { wide = innerWidth; tall = 0; }          // rotation: measure again
    tall = Math.max(tall, vv.height, document.activeElement && document.activeElement.closest && document.activeElement.closest('.cm-editor, textarea, input') ? 0 : innerHeight);
    const up = small.matches && vv.height < tall - 120, a = document.activeElement;
    const inPanel = !!(a && a.closest && a.closest('.rm-panel'));
    R.classList.toggle('kb', up && !inPanel);    // typing code: the editor gets the screen
    R.classList.toggle('kbp', up && inPanel);    // typing input: the Input box gets the screen
    R.style.height = small.matches ? vv.height + 'px' : '';
    R.style.transform = small.matches && vv.offsetTop ? `translateY(${vv.offsetTop}px)` : '';
  };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); R.addEventListener('focusin', () => setTimeout(fit, 50)); R.addEventListener('focusout', () => setTimeout(fit, 50)); }

  // ---------------- events
  R.addEventListener('pointerdown', e => { const m = $('#sf-dlmenu'); if (m && !m.hidden && !e.target.closest('.rm-dl')) { m.hidden = true; $('#sf-down').setAttribute('aria-expanded', 'false'); } });
  R.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.open) { show(d.open); if (matchMedia('(max-width: 860px)').matches && t.classList.contains('rm-file')) toggleSide(false); }
    else if (d.close) closeTab(d.close);
    else if (d.ren) renameFile(d.ren);
    else if (d.del) deleteFile(d.del);
    else if (d.proj) { openProject(d.proj); sideTab = 'files'; drawSide(); }
    else if (d.pren) renameProj(d.pren);
    else if (d.pdel) deleteProj(d.pdel);
    else if (d.ex) openExample(d.ex);
    else if (d.dl) { $('#sf-dlmenu').hidden = true; ({ file: downloadFile, zip: downloadAll, pdf: downloadPdf })[d.dl](); }
    else if (d.svload) restore(d.svload);
    else if (d.svdel) delSave(d.svdel);
    else if (d.st) { sideTab = d.st; drawSide(); }
    else if (d.pt) setPanel(d.pt);
    else if (d.prob) { const x = last.errors[+d.prob]; if (x && x.file) { show(x.file).ed.goto(x.line); } }
    else if (d.keep) {
      const f = last.outputs[+d.keep]; if (!f) return;
      P.files[f.name] = f.content; if (!P.order.includes(f.name)) P.order.push(f.name);
      const e2 = eds.get(f.name); if (e2) e2.ed.value = f.content;
      drawSide(); save(); toast(`${f.name} added to the project`);
    }
    else if (d.ins !== undefined) { const a = active(); a && a.ed.insert(d.ins); }
  });
  $('#rm-tabs').addEventListener('auxclick', e => { const t = e.target.closest('[data-f]'); if (t && e.button === 1) closeTab(t.dataset.f); });
  $('#rm-run').onclick = () => doRun();
  $('#rm-side').onclick = () => toggleSide();
  $('#rm-scrim').onclick = () => toggleSide(false);
  $('#rm-panelbtn').onclick = () => togglePanel();
  $('#rm-clear').onclick = () => term('');
  $('#rm-copy').onclick = async () => {
    const t = $('#rm-term').innerText.trim(); if (!t) return toast('Nothing to copy yet');
    try { await navigator.clipboard.writeText(t); toast('Output copied'); } catch { toast('Could not copy'); }
  };
  $('#rm-cmd').onclick = () => openPalette('file');
  $('#rm-proj').onclick = () => { sideTab = 'projects'; toggleSide(true); drawSide(); };
  $('#rm-sound').onclick = () => { sound.set(!sound.on); const b = $('#rm-sound'); b.setAttribute('aria-pressed', sound.on); b.innerHTML = icon(sound.on ? 'Volume2' : 'VolumeX', 18); };
  const stdin = $('#rm-stdin'); stdin.value = P.stdin || ''; stdin.oninput = () => { P.stdin = stdin.value; save(); };
  const onKey = e => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'F9' || (mod && e.key === 'Enter')) { e.preventDefault(); doRun(); }
    else if (mod && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); openPalette('cmd'); }
    else if (e.key === 'F1') { e.preventDefault(); openPalette('cmd'); }
    else if (mod && !e.shiftKey && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); openPalette('file'); }
    else if (mod && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); toggleSide(); }
    else if (mod && (e.key === 'j' || e.key === 'J')) { e.preventDefault(); togglePanel(); }
    else if (mod && (e.key === 's' || e.key === 'S') && !e.defaultPrevented) { e.preventDefault(); saveNow(); sound.save(); toast('Saved in this browser'); }
  };
  addEventListener('keydown', onKey);
  const onUnload = () => saveNow();
  addEventListener('pagehide', onUnload);

  // first paint; a phone-sized window keeps the file drawer shut until asked
  const onSmall = () => { const on = !small.matches && S.sideOpen; R.dataset.side = on ? 'open' : 'closed'; $('#rm-side').setAttribute('aria-pressed', on); };
  small.addEventListener('change', onSmall); onSmall(); fit(); small.addEventListener('change', fit);
  if (!P.open.length && P.order.length) P.open = [P.order[0]];
  P.open = P.open.filter(n => n in P.files);
  if (!(P.active in P.files)) P.active = P.open[0] || null;
  for (const n of P.open) editorFor(n);
  if (P.active) show(P.active); else { drawTabs(); drawSide(); }
  drawProblems(); drawOutputs();
  const touch = matchMedia('(pointer: coarse)').matches;
  term(`<div class="t-line t-dim">Fortran Playground · real gfortran on Compiler Explorer</div>` + (touch
    ? `<div class="t-line t-dim">Tap Run to compile and run. The file button at the top left shows your files, projects and examples.</div>`
    : `<div class="t-line t-dim">Press <kbd>F9</kbd> or <kbd>Ctrl</kbd><kbd>Enter</kbd> to run, <kbd>Ctrl</kbd><kbd>P</kbd> to find a file or command.</div>`));
  codeSize(0);
  if (!openShared(location.hash) && S.moved) { delete S.moved; store.set('room', S); setTimeout(() => toast('Your old playground code is here, in the project My playground code.'), 400); }

  return {
    hash(h) { openShared(h); },
    destroy() {
      saveNow(); removeEventListener('keydown', onKey); removeEventListener('pagehide', onUnload); small.removeEventListener('change', onSmall); small.removeEventListener('change', fit); if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
      for (const e of eds.values()) e.ed.view.destroy(); eds.clear(); if (palette) palette.remove();
    },
  };
}
