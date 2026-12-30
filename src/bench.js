// The workbench: question list, editor, line-printer output, question / logic / explanation / saves.
import content from './content.json';
import { createEditor } from './editor.js';
import { run, hint } from './compiler.js';
import { evaluate, tokEq } from './judge.js';
import { sound } from './sound.js';
import { cardCanvas } from './cards.js';
import { icon } from './icons.js';
import * as store from './store.js';
import { esc, $, $$, toast, ask, when, reduced } from './ui.js';
import { learnHtml } from './learn.js';
import { EXAMPLES, shareUrl, readShared } from './examples.js';
import { codeIssues, readsFile, hiddenOk, NEEDS_FILE } from './rules.js';
import HIDDEN from './hidden.json';
import { buildPrompt, callGemini } from './ai-prompt.js';
import { renderGraph } from './graph.js';
import { makePdf } from './pdf.js';
import { forgetUsage } from './usage.js';
import { resolveInputs, opens } from './files.js';

const P = Object.fromEntries(content.problems.map(p => [p.id, p]));
const Q = content.questions, X = content.explain;
const label = id => id.replace(/^a(\d+)q(\d+)$/, '$1.$2');
export const groups = () => {
  const g = {};
  for (const p of content.problems) (g[p.a] = g[p.a] || []).push(p);
  return Object.entries(g).map(([a, list]) => ({ a: +a, list }));
};

export const PLAY = `program playground
    implicit none
    integer :: n, i
    real(8) :: s

    print *, 'How many terms?'
    read(*,*) n
    s = 0d0
    do i = 1, n
        s = s + 1d0 / i**2
    end do
    print '(a, i0, a, f12.8)', 'Sum of 1/i^2 for ', n, ' terms = ', s
end program playground
`;

function starter(p) {
  const name = p.source.replace(/\.f90$/i, '');
  const ins = p.inputs.map((f, i) => `    open(${10 + i}, file='${f.name}')`);
  const outs = p.expected.map((f, i) => `    open(${20 + i}, file='${f.name}')`);
  const closes = [...p.inputs.map((_, i) => 10 + i), ...p.expected.map((_, i) => 20 + i)].map(u => `    close(${u})`);
  return [`program ${name}`, '    implicit none', '', ...ins, ...outs, '', '    ! your code here', '', ...closes, `end program ${name}`, ''].join('\n');
}

const draftKey = id => 'draft:' + id;
function loadDraft(id) {
  const p = P[id];
  const d = store.get(draftKey(id), null);
  if (d) return d;
  if (!p) return { code: PLAY, stdin: '100\n', files: {} };
  return { code: starter(p), stdin: '', files: Object.fromEntries(p.inputs.map(f => [f.name, f.content])) };
}

export function mountBench(root, startId) {
  root.innerHTML = `
  <div class="bench view-in">
    <header class="bar">
      <button class="btn ghost icon" id="b-side" aria-label="Question list" aria-expanded="true">${icon('PanelLeft')}</button>
      <a class="mark" href="#/" aria-label="Fortran Deck home">${MARK}<span>Fortran Deck</span></a>
      <div class="crumb"><span class="qid" id="b-qid"></span><b class="tt" id="b-title"></b></div>
      <div class="grow"></div>
      <button class="btn primary" id="b-run" title="Run (F9 or Ctrl+Enter)">${icon('Play')}<span>Run</span><span class="key">F9</span></button>
      <button class="btn" id="b-check" title="Check against the sheet (F8)">${icon('ClipboardCheck')}<span>Check</span><span class="key">F8</span></button>
      <button class="btn ghost icon hide-s" id="b-save" aria-label="Save a version (Ctrl+S)" title="Save a version (Ctrl+S)">${icon('Save')}</button>
      <span class="sep"></span>
      <button class="btn ghost icon" id="b-sound" aria-label="Sound" aria-pressed="${sound.on}">${icon(sound.on ? 'Volume2' : 'VolumeX')}</button>
      <div class="menu">
        <button class="btn ghost icon" id="b-more" aria-label="More" aria-haspopup="true" aria-expanded="false">${icon('ChevronDown')}</button>
        <div class="menu-list" id="b-menu" role="menu">
          <button role="menuitem" data-act="save">${icon('Save')}Save a version</button>
          <button role="menuitem" data-act="reset">${icon('RotateCcw')}Start over from the template</button>
          <button role="menuitem" data-act="share" class="p-only">${icon('Share2')}Copy a share link</button>
          <button role="menuitem" data-act="solution" class="q-only">${icon('Eye')}Load the sheet's solution</button>
          <hr>
          <button role="menuitem" data-act="dlcode">${icon('Download')}Download this code (.f90)</button>
          <button role="menuitem" data-act="pdf">${icon('FileType')}Download as PDF</button>
          <button role="menuitem" data-act="backup">${icon('FileDown')}Download backup of all my work</button>
          <button role="menuitem" data-act="restore">${icon('FileUp')}Load a backup file</button>
          <hr>
          <button role="menuitem" data-act="bigger">${icon('ZoomIn')}Bigger code text</button>
          <button role="menuitem" data-act="smaller">${icon('ZoomOut')}Smaller code text</button>
          <button role="menuitem" data-act="keys">${icon('Keyboard')}Keyboard shortcuts</button>
          <hr>
          <a role="menuitem" class="credit" href="${AUTHOR_URL}" target="_blank" rel="noopener">Made by ${AUTHOR}</a>
        </div>
      </div>
    </header>
    <nav class="mtabs" role="tablist" aria-label="View"><button role="tab" data-m="code" aria-selected="true">Code</button><button role="tab" data-m="info" aria-selected="false">Question</button></nav>
    <div class="body" data-m="code" id="b-body">
      <aside class="side" id="b-list" aria-label="Questions"></aside>
      <section class="mid" id="b-mid" aria-label="Editor and output">
        <div class="ed" id="b-ed"></div>
        <div class="keybar" id="b-keys" role="toolbar" aria-label="Fortran symbols">${KEYS.map(([k, t]) => `<button type="button" data-ins="${esc(t)}">${esc(k)}</button>`).join('')}</div>
        <div class="out">
          <div class="tabs" role="tablist" aria-label="Output">
            <button role="tab" data-o="print" aria-selected="true">Output</button>
            <button role="tab" data-o="files" aria-selected="false">Files <span class="n" id="n-files"></span></button>
            <button role="tab" data-o="input" aria-selected="false">Input</button>
            <button role="tab" data-o="build" aria-selected="false">Build <span class="n" id="n-build"></span></button>
            <button role="tab" data-o="graph" aria-selected="false">Graph</button>
            <span class="grow"></span>
            <button class="btn ghost icon sm" id="b-max" aria-label="Bigger output">${icon('Maximize2')}</button>
          </div>
          <div class="pane" data-o="print"></div>
          <div class="pane" data-o="files" hidden></div>
          <div class="pane" data-o="input" hidden></div>
          <div class="pane" data-o="build" hidden></div>
          <div class="pane" data-o="graph" hidden></div>
          <div class="reader" id="b-reader" aria-hidden="true">${'<i></i>'.repeat(7)}</div>
        </div>
      </section>
      <aside class="info" aria-label="About this question">
        <div class="tabs" role="tablist" aria-label="Question details" id="b-itabs"></div>
        <div class="pane" id="b-info"></div>
      </aside>
    </div>
  </div>`;

  let id = null, p = null, draft = null, last = null, verdict = null, outTab = 'print', infoTab = 'q', lang = store.get('lang', 'en'), hints = 1;
  const ed = createEditor($('#b-ed'), { onChange: v => { draft.code = v; persist(); }, onRun: doRun, onCheck: doCheck, onSave: saveVersion, onCopy: n => toast('Copied ' + n + (n === 1 ? ' line' : ' lines')) });
  let saveT = 0;
  const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => store.set(draftKey(id), draft), 300); };

  /* ---------- question list ---------- */
  function renderList() {
    const prog = store.progress();
    const open = store.get('open', { [String(p ? p.a : 1)]: true });
    $('#b-list').innerHTML = `<a class="play" href="#/play" ${id === 'play' ? 'aria-current="page"' : ''}>${icon('FlaskConical')}Playground</a>` +
      groups().map(g => {
        const done = g.list.filter(x => prog[x.id] && prog[x.id].pass).length, isOpen = !!open[g.a] || (p && p.a === g.a);
        return `<div class="grp"><button aria-expanded="${isOpen}" data-a="${g.a}">${icon('ChevronRight', 14).replace('class="ic"', 'class="ic chev"')}Assignment ${g.a}<span class="cnt">${done}/${g.list.length}</span></button>
        <ul ${isOpen ? '' : 'hidden'}>${g.list.map(x => {
          const s = prog[x.id];
          return `<li><a href="#/q/${x.id}" ${x.id === id ? 'aria-current="page"' : ''}><span class="qn">${label(x.id)}</span><span class="tt">${esc(Q[x.id] ? Q[x.id].t : x.source)}</span>${s ? `<span class="st ${s.pass ? '' : 'tried'}" title="${s.pass ? 'Passed' : 'Tried'}">${icon(s.pass ? 'Check' : 'CircleDashed', 14)}</span>` : '<span class="st"></span>'}</a></li>`;
        }).join('')}</ul></div>`;
      }).join('');
  }
  $('#b-list').addEventListener('click', e => {
    const b = e.target.closest('.grp > button');
    if (b) {
      const ul = b.nextElementSibling, on = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', on); ul.hidden = !on;
      const open = store.get('open', {}); open[b.dataset.a] = on; store.set('open', open);
      sound.click();
    } else if (e.target.closest('a') && innerWidth <= 1100) $('#b-body').classList.remove('sideopen');
  });
  $('#b-side').onclick = () => {
    const body = $('#b-body');
    if (innerWidth <= 1100) body.classList.toggle('sideopen'); else body.classList.toggle('noside');
    $('#b-side').setAttribute('aria-expanded', innerWidth <= 1100 ? body.classList.contains('sideopen') : !body.classList.contains('noside'));
    sound.whoosh();
  };

  /* ---------- tabs ---------- */
  function setOut(t) {
    outTab = t;
    $$('.out .tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.o === t));
    $$('.out .pane').forEach(x => { x.hidden = x.dataset.o !== t; });
    if (t === 'graph') renderDeck();
    if (t === 'input') renderInputs();
  }
  $('.out .tabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) { setOut(b.dataset.o); sound.click(); } });
  $('#b-max').onclick = () => {
    const m = $('#b-mid').classList.toggle('outmax');
    $('#b-max').innerHTML = icon(m ? 'Minimize2' : 'Maximize2');
    $('#b-max').setAttribute('aria-label', m ? 'Smaller output' : 'Bigger output');
  };
  $('.mtabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('.mtabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    $('#b-body').dataset.m = b.dataset.m;
  });

  /* ---------- right panel ---------- */
  function infoTabs() {
    const t = p ? [['q', 'Question'], ['logic', 'Logic'], ['ex', 'Explain'], ['saves', 'Saves']] : [['guide', 'Examples'], ['sheet', 'Cheat sheet'], ['saves', 'Saves']];
    if (!t.some(x => x[0] === infoTab)) infoTab = t[0][0];
    $('#b-itabs').innerHTML = t.map(([k, n]) => `<button role="tab" data-i="${k}" aria-selected="${k === infoTab}">${n}${k === 'saves' ? ` <span class="n">${store.saves(id).length || ''}</span>` : ''}</button>`).join('');
    renderInfo();
  }
  $('#b-itabs').addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) { infoTab = b.dataset.i; infoTabs(); sound.click(); } });

  function renderInfo() {
    const box = $('#b-info'), q = p && Q[id], x = p && X[id];
    box.scrollTop = 0;
    if (infoTab === 'q') {
      box.innerHTML = `<div class="doc"><h2>${esc(q.t)}</h2><div class="topic">${esc(q.topic || '')}</div>${NEEDS_FILE.has(id) ? q.h : q.h.replace(/Input file:/g, 'Data file (optional: you may also put the data in your code):')}
        <div class="files-need"><div>Reads ${p.inputs.map(f => `<span>${esc(f.name)}</span>`).join(', ') || 'no files'}</div><div>Writes ${p.expected.map(f => `<span>${esc(f.name)}</span>`).join(', ')}</div><div class="muted">These are the sheet's names. Here any file name works; in the exam, use these.</div></div>
        <div class="reveal-sol"><button class="btn sm" data-act="solution">${icon('Eye', 14)}Load the sheet's solution</button></div></div>`;
    } else if (infoTab === 'logic') {
      const n = x ? Math.min(hints, x.logic.length) : 0;
      box.innerHTML = x ? `<div class="doc">${learnHtml(id)}<div class="doc-head"><h3>How to think about it</h3></div><p class="topic">One hint at a time. Try the next line of code before you open the next hint.</p><ol class="steps">${x.logic.slice(0, n).map(s => `<li class="hint-in"><div>${s}</div></li>`).join('')}</ol>
        ${n < x.logic.length ? `<div class="reveal-sol"><button class="btn sm" data-hint="1">${icon('Lightbulb', 14)}Next hint (${n + 1} of ${x.logic.length})</button><button class="btn ghost sm" data-hint="all">Show all</button></div>` : ''}</div>` : '<p class="empty">No notes for this question yet.</p>';
    } else if (infoTab === 'ex') {
      const part = k => (x[k] && (x[k][lang] || x[k])) || [];
      const basics = x && x.basics ? (x.basics[lang] || x.basics.en) : null;
      box.innerHTML = x ? `<div class="doc">${learnHtml(id)}<div class="doc-head"><h3>The solution, line by line</h3><div class="langsw" role="group" aria-label="Language"><button data-lang="en" aria-pressed="${lang === 'en'}">EN</button><button data-lang="bn" aria-pressed="${lang === 'bn'}" aria-label="Bangla">B</button></div></div>
        ${basics ? `<h3 style="font-size:15px;margin:4px 0 10px">${lang === 'bn' ? 'আগে basics' : 'Basics first'}</h3><ul>${basics.map(s => `<li>${s}</li>`).join('')}</ul><h3 style="font-size:15px;margin:18px 0 10px">${lang === 'bn' ? 'Code-এর ব্যাখ্যা' : 'The code'}</h3>` : ''}
        <ol class="steps">${(lang === 'bn' ? x.bn : x.en).map(s => `<li><div>${s}</div></li>`).join('')}</ol></div>` : '<p class="empty">No explanation for this question yet.</p>';
    } else if (infoTab === 'guide') {
      box.innerHTML = `<div class="doc"><h2>Playground</h2><p class="topic">Your free space: no question, no checking. Pick a program, press Run, then change it and see what happens.</p>
        <div class="share-row"><button class="btn sm" data-act="share">${icon('Share2', 14)}Copy a share link</button><span>Send your program to a friend. The link opens it here.</span></div>
        <ul class="exs">${EXAMPLES.map(x => `<li><button class="ex" data-ex="${x.id}"><b>${esc(x.t)}</b><span>${esc(x.say)}</span><small>${icon('Play', 13)}Load and run</small></button></li>`).join('')}</ul></div>`;
    } else if (infoTab === 'sheet') {
      box.innerHTML = `<div class="doc"><h2>Cheat sheet</h2>${content.cheatsheet}</div>`;
    } else renderSaves();
  }
  $('#b-info').addEventListener('click', async e => {
    const lb = e.target.closest('[data-lang]');
    if (lb) { lang = lb.dataset.lang; store.set('lang', lang); renderInfo(); sound.click(); return; }
    const h = e.target.closest('[data-hint]');
    if (h) { hints = h.dataset.hint === 'all' ? 99 : hints + 1; renderInfo(); sound.click(); return; }
    const a = e.target.closest('[data-act]');
    if (a && (a.dataset.act === 'solution' || a.dataset.act === 'share')) return menuAct(a.dataset.act);
    const ex = e.target.closest('[data-ex]');
    if (ex) return loadExample(ex.dataset.ex);
    const s = e.target.closest('[data-sv]');
    if (s) saveAction(s.dataset.sv, s.dataset.id);
  });

  /* ---------- saves ---------- */
  function renderSaves() {
    const list = store.saves(id);
    $('#b-info').innerHTML = `<div class="saves-head"><p>Every Check is saved here. Save your own versions with Ctrl+S.</p><button class="btn sm" data-sv="new">${icon('Save', 14)}Save now</button></div>` +
      (list.length ? `<ul class="saves">${list.map(s => `<li class="sv"><div class="sv-top"><b>${esc(s.label)}</b><time>${when(s.at)}</time></div>
        ${s.verdict ? `<span class="tag ${s.verdict.pass ? 'pass' : 'fail'}">${esc(s.verdict.title)}</span>` : ''}
        <div class="sv-acts"><button class="btn ghost sm" data-sv="view" data-id="${s.id}">${icon('Eye', 14)}View</button><button class="btn ghost sm" data-sv="open" data-id="${s.id}">${icon('FileText', 14)}Open in editor</button><button class="btn ghost sm" data-sv="rename" data-id="${s.id}">${icon('Pencil', 14)}Rename</button><button class="btn ghost sm" data-sv="del" data-id="${s.id}" aria-label="Delete">${icon('Trash2', 14)}</button></div>
        <pre hidden id="sv-${s.id}">${esc(s.code)}</pre></li>`).join('')}</ul>` : '<p class="empty">Nothing saved yet. Press Check, or Ctrl+S, and your code is kept here.</p>');
  }
  async function saveAction(act, sid) {
    if (act === 'new') return saveVersion();
    const s = store.saves(id).find(x => x.id === sid); if (!s) return;
    if (act === 'view') { const pre = document.getElementById('sv-' + sid); pre.hidden = !pre.hidden; return; }
    if (act === 'open') {
      if (ed.value !== s.code) store.addSave(id, { label: 'Before opening a save', code: ed.value, stdin: draft.stdin, auto: true });
      ed.value = s.code; draft.code = s.code; if (s.stdin != null) draft.stdin = s.stdin; persist();
      toast('Opened "' + s.label + '". Your previous code is saved too.'); sound.whoosh(); infoTabs(); renderInputs();
      if (innerWidth <= 760) $('.mtabs [data-m=code]').click();
      return;
    }
    if (act === 'rename') { const n = await ask({ title: 'Rename this save', input: s.label, ok: 'Rename' }); if (n) { store.editSave(id, sid, o => ({ ...o, label: n, auto: false })); renderSaves(); } return; }
    if (act === 'del') { const ok = await ask({ title: 'Delete this save?', text: s.label + '. This cannot be undone.', ok: 'Delete' }); if (ok) { store.editSave(id, sid, () => null); infoTabs(); } }
  }
  async function saveVersion() {
    const n = await ask({ title: 'Save a version', text: 'Give it a name you will recognise later.', input: 'Try ' + (store.saves(id).filter(s => !s.auto).length + 1), ok: 'Save' });
    if (!n) return;
    store.addSave(id, { label: n, code: ed.value, stdin: draft.stdin });
    sound.save(); toast('Saved "' + n + '"'); infoTabs();
  }

  /* ---------- input pane ---------- */
  // show the question's data file under the name the code opens (like renaming the file beside the program)
  const sheetName = n => (draft.orig && draft.orig[n]) || n;
  function syncNames() {
    if (!p) return false;
    const { aliases } = resolveInputs(ed.value, draft.files), opened = new Set(opens(ed.value).map(o => o.name));
    let changed = false;
    for (const { name, from } of aliases) {
      if (opened.has(from) || !(from in draft.files)) continue;
      draft.files = Object.fromEntries(Object.entries(draft.files).map(([k, v]) => [k === from ? name : k, v]));
      draft.orig = draft.orig || {};
      draft.orig[name] = sheetName(from); delete draft.orig[from];
      changed = true;
    }
    if (changed) persist();
    return changed;
  }
  function renderInputs() {
    const box = $('.pane[data-o=input]');
    const names = Object.keys(draft.files);
    const kb = readsKeyboard(ed.value), opened = p ? resolveInputs(ed.value, Object.fromEntries(p.inputs.map(f => [f.name, f.content]))).aliases : [];
    box.innerHTML = `<div class="files">
      ${p && p.inputs.length ? `<p class="in-note">${icon('Info', 14)}<span>The question's data file is already beside your program. Open it under <b>any name</b> you like, for example <code>open(10, file='${esc(opened[0] ? opened[0].name : 'data.txt')}')</code> or the sheet's own name, and it gets this data${opened.length ? ` (your code opens <b>${opened.map(a => esc(a.name)).join(', ')}</b>)` : ''}.${NEEDS_FILE.has(id) ? ' This question asks you to read it from a file.' : ' You may also put the data straight into your code.'} Output can go to any file name or the screen.</span></p>` : ''}
      ${kb || !p ? `<div class="fbox"><header><b>Typed input</b><span class="grow"></span><span class="muted">${kb ? 'your code reads from the keyboard' : 'only for read(*,*)'}</span></header><label class="sr" for="b-stdin">Typed input</label><textarea id="b-stdin" spellcheck="false" placeholder="What you would type in the black window when the program waits, one answer per line. Example:\n5\n1 2 3 4 5">${esc(draft.stdin || '')}</textarea></div>` : ''}
      ${names.map(n => `<div class="fbox"><header><b>${esc(n)}</b><span class="grow"></span>${sheetName(n) !== n ? `<span class="muted">sheet: ${esc(sheetName(n))}</span>` : ''}${p && p.inputs.find(f => f.name === sheetName(n)) ? `<button class="btn ghost sm" data-rf="${esc(n)}">${icon('RotateCcw', 14)}Reset</button>` : `<button class="btn ghost sm" data-df="${esc(n)}">${icon('Trash2', 14)}Remove</button>`}</header><label class="sr" for="f-${esc(n)}">${esc(n)}</label><textarea id="f-${esc(n)}" data-f="${esc(n)}" spellcheck="false">${esc(draft.files[n])}</textarea></div>`).join('')}
      <div><button class="btn sm" data-af>${icon('Upload', 14)}Add my own data file</button>${p ? '<p class="muted" style="font-size:13px;margin-top:10px">Run uses the files here (you may edit them). Check always uses the question\'s own data.</p>' : ''}</div></div>`;
  }
  $('.pane[data-o=input]').addEventListener('input', e => {
    if (e.target.id === 'b-stdin') draft.stdin = e.target.value;
    else if (e.target.dataset.f) draft.files[e.target.dataset.f] = e.target.value;
    persist();
  });
  $('.pane[data-o=input]').addEventListener('click', async e => {
    const r = e.target.closest('[data-rf]'), d = e.target.closest('[data-df]'), a = e.target.closest('[data-af]');
    if (r) { draft.files[r.dataset.rf] = p.inputs.find(f => f.name === sheetName(r.dataset.rf)).content; persist(); renderInputs(); toast('Input file reset'); }
    if (d) { delete draft.files[d.dataset.df]; persist(); renderInputs(); }
    if (a) {
      const n = await ask({ title: 'Add my own data file', text: 'Give it the same name your program opens, for example data.txt.', input: 'data.txt', ok: 'Add' });
      if (!n) return;
      if (!/^[\w.\-]{1,60}$/.test(n)) return toast('Use letters, digits, dots, dashes or underscores only');
      draft.files[n] = draft.files[n] || ''; persist(); renderInputs();
      const t = document.getElementById('f-' + n); t && t.focus();
    }
  });

  /* ---------- output ---------- */
  let feedT = [];
  function printPaper(res) {
    feedT.forEach(clearTimeout); feedT = [];
    const box = $('.pane[data-o=print]');
    const parts = [];
    if (verdict) parts.push(verdictHtml(verdict));
    if (!res) { box.innerHTML = parts.join('') + coach(); return; }
    if (!res.ok) { box.innerHTML = parts.join('') + `<p class="empty">Not built. ${res.errors.filter(e => e.type === 'error').length || 'Some'} error(s) are listed in the Build tab and marked in the editor.</p>`; return; }
    const lines = [];
    const push = (s, cls = '') => s.replace(/\n$/, '').split('\n').forEach(l => lines.push([l, cls]));
    if (res.stdout.trim()) push(res.stdout); else if (!res.outputs.length) push('(the program printed nothing)', 'muted');
    for (const o of res.outputs) { if (lines.length) lines.push(['', '']); push('---- ' + o.name + ' ----', 'muted'); push(o.content || '(empty file)'); }
    if (res.code !== 0 && res.stderr.trim()) { lines.push(['', '']); push(res.stderr.trim(), 'err'); }
    const head = `<div class="head"><span>${esc(res.compiler)}</span><span>${(res.ms / 1000).toFixed(1)} s${res.code ? ', exit code ' + res.code : ''}</span></div>`;
    const used = !p || readsKeyboard(ed.value) ? String(draft.stdin || '').trim() : '';
    if (used) parts.push(`<div class="used"><span class="muted">Keyboard input</span><code>${esc(used.split('\n').slice(0, 3).join('  /  ') + (used.split('\n').length > 3 ? '  ...' : ''))}</code><button class="lnk" data-go="input">Change</button></div>`);
    box.innerHTML = parts.join('') + `<div class="paper">${head}<pre></pre></div>`;
    const pre = $('pre', box), anim = !reduced() && lines.length;
    lines.forEach(([l, c], i) => {
      const s = document.createElement('span'); s.className = 'ln ' + c; s.textContent = l || ' ';
      if (anim && i < 60) { s.classList.add('in'); s.style.animationDelay = i * 28 + 'ms'; if (i % 2 === 0 && i < 40) feedT.push(setTimeout(() => sound.printLine(), i * 28)); }
      pre.appendChild(s);
    });
  }
  function coach() {
    const k = s => `<kbd class="kb">${s}</kbd>`;
    return `<ol class="coach">${p ? `<li><b>Read the <button class="lnk" data-go="q">question</button>.</b> Stuck? See the picture, the video and one <button class="lnk" data-go="logic">hint</button> at a time.</li>
      <li><b>Write your code</b> where it says <code>! your code here</code>.</li>` : `<li><b>Pick a fun <button class="lnk" data-go="guide">example</button></b> (fractal, dice, primes), or write your own.</li>
      <li><b>Keyboard input</b> goes in the <button class="lnk" data-go="input">Input tab</button>. If it is empty, Run asks you for it.</li>`}
      <li><button class="btn sm primary" data-go="run">${icon('Play', 14)}Run</button> ${k('F9')} to see what it prints.</li>
      ${p ? `<li><button class="btn sm" data-go="check">${icon('ClipboardCheck', 14)}Check</button> ${k('F8')} to compare with the sheet. Every check is saved.</li>` : ''}</ol>`;
  }
  function nextOpen() {
    const prog = store.progress(), all = content.problems.map(x => x.id), i = all.indexOf(id);
    return [...all.slice(i + 1), ...all.slice(0, i)].find(x => !(prog[x] && prog[x].pass));
  }
  function verdictHtml(v) {
    const nx = v.pass && nextOpen();
    const act = v.pass ? (nx ? `<a class="btn sm primary" href="#/q/${nx}">Next: ${label(nx)}${icon('ArrowRight', 14)}</a>` : '<span class="muted">Every question passed.</span>')
      : `<button class="btn sm" data-go="logic">${icon('Lightbulb', 14)}Get a hint</button>`;
    const ai = `<button class="btn sm ghost" data-go="ai">${icon('Sparkles', 14)}Ask AI to review</button>`;
    return `<div class="verdict ${v.pass ? 'pass' : v.level}" role="status"><div><h3>${esc(v.title)}</h3><p>${esc(v.summary)}</p><div class="v-act">${act}${ai}</div></div>${v.pass ? '<span class="stamp go">Accepted</span>' : ''}</div>`;
  }
  $('#b-mid').addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); if (!g) return;
    const t = g.dataset.go;
    if (t === 'run') return doRun();
    if (t === 'check') return doCheck();
    if (t === 'ai') return aiReview(g);
    if (t === 'aikey') return aiKey();
    if (t === 'input') { renderInputs(); setOut('input'); const s = $('#b-stdin'); s && s.focus(); return; }
    infoTab = t; infoTabs(); sound.click();
    if (innerWidth <= 760) $('.mtabs [data-m=info]').click();
  });
  $('#b-keys').addEventListener('pointerdown', e => e.preventDefault());   // keep the phone keyboard open
  $('#b-keys').addEventListener('click', e => { const b = e.target.closest('[data-ins]'); if (b) { ed.insert(b.dataset.ins); sound.key(); } });
  function renderFiles(res) {
    const box = $('.pane[data-o=files]');
    const n = res && res.ok ? res.outputs.length : 0;
    $('#n-files').textContent = n || '';
    if (verdict && verdict.details.length) {
      box.innerHTML = verdictHtml(verdict).replace('stamp go', 'stamp') + `<div class="files">${verdict.details.map(d => {
        const a = d.mine == null ? [] : d.mine.replace(/\s+$/, '').split('\n'), e = d.exp.replace(/\s+$/, '').split('\n');
        let L = '', R = '';
        for (let i = 0; i < Math.max(a.length, e.length); i++) {
          const same = a[i] !== undefined && e[i] !== undefined && (tokEq(a[i], e[i]) || d.manual || verdict.pass);
          const cl = same ? '' : a[i] === undefined || e[i] === undefined ? 'miss' : 'bad';
          L += `<div class="dl ${cl}">${esc(a[i] ?? '')}</div>`; R += `<div class="dl ${cl}">${esc(e[i] ?? '')}</div>`;
        }
        return `<div class="fbox"><header><b>${esc(d.mineName || d.name)}</b><span class="grow"></span>${d.mine == null ? '<span class="muted">not created</span>' : ''}</header><div class="diff"><div><h4>Yours</h4>${L}</div><div><h4>Expected</h4>${R}</div></div></div>`;
      }).join('')}</div>`;
      return;
    }
    if (!res || !res.ok) { box.innerHTML = '<p class="empty">Files your program writes appear here after a run.</p>'; return; }
    box.innerHTML = n ? `<div class="files">${res.outputs.map(o => `<div class="fbox"><header><b>${esc(o.name)}</b><span class="grow"></span><button class="btn ghost sm" data-copy="${esc(o.name)}">${icon('Copy', 14)}Copy</button></header><pre>${esc(o.content)}</pre></div>`).join('')}</div>` : '<p class="empty">This run wrote no files.</p>';
  }
  $('.pane[data-o=files]').addEventListener('click', e => {
    const b = e.target.closest('[data-copy]'); if (!b || !last) return;
    const o = last.outputs.find(x => x.name === b.dataset.copy);
    navigator.clipboard.writeText(o.content).then(() => toast('Copied ' + o.name));
  });
  function renderBuild(res) {
    const box = $('.pane[data-o=build]');
    const errs = res ? res.errors : [];
    const nE = errs.filter(e => e.type !== 'warning').length;
    $('#n-build').textContent = errs.length || ''; $('#n-build').className = 'n' + (nE ? ' bad' : '');
    if (!res) { box.innerHTML = '<p class="empty">Compiler messages appear here.</p>'; return; }
    box.innerHTML = (errs.length ? `<ul class="errs">${errs.map((e, i) => `<li class="${e.type}"><button data-line="${e.line}" data-i="${i}"><span class="where">${e.line ? 'line ' + e.line : 'link'}</span><span class="what">${esc(e.msg)}${hint(e.msg) ? `<span class="hint">${esc(hint(e.msg))}</span>` : ''}</span></button></li>`).join('')}</ul>` : `<p class="empty">${res.ok ? 'Built with no errors or warnings.' : ''}</p>`) +
      (res.log ? `<pre class="log">${esc(res.log)}</pre>` : '');
  }
  $('.pane[data-o=build]').addEventListener('click', e => { const b = e.target.closest('[data-line]'); if (b && +b.dataset.line) { ed.goto(+b.dataset.line); if (innerWidth <= 760) $('.mtabs [data-m=code]').click(); } });

  let deckFor = '';
  function renderDeck() {   // the Graph tab
    const box = $('.pane[data-o=graph]');
    if (!last || !last.ok) { box.innerHTML = '<p class="empty">Run your program, and any table of numbers it prints is drawn here as a graph.</p>'; return; }
    if (deckFor === 'drawn') return;
    deckFor = 'drawn';
    renderGraph(box, [...(last.outputs || []).map(o => ({ name: o.name, text: o.content })), { name: 'the screen', text: last.stdout || '' }], reduced());
  }

  /* ---------- run and check ---------- */
  let busy = false, dead = false;
  function setBusy(on, which) {
    busy = on;
    for (const b of ['#b-run', '#b-check']) { $(b).disabled = on; $(b).classList.toggle('busy', on && b === which); }
    if (on) {
      const r = $('#b-reader'); r.classList.remove('go'); void r.offsetWidth; r.classList.add('go');
      $$('i', r).forEach((x, i) => { x.style.animationDelay = i * 70 + 'ms'; });
      sound.reader(Math.max(8, ed.value.split('\n').length));
    }
  }
  async function exec(kind) {
    if (busy) return;
    sound.unlock();
    const check = kind === 'check';
    if (readsKeyboard(ed.value) && !String(draft.stdin || '').trim()) {
      const v = await ask({ title: 'Your program reads from the keyboard', text: 'Type what you would type in the black window when it waits. One answer per line; several numbers read together can go on one line with spaces.', area: { placeholder: 'for example\n5\n1 2 3 4 5' }, ok: 'Run', cancel: 'Cancel' });
      if (v == null) return;
      draft.stdin = v + '\n'; persist(); renderInputs();
    }
    const sid = id, sp = p, code = ed.value, stdin = draft.stdin;
    setBusy(true, check ? '#b-check' : '#b-run');
    if (syncNames()) { renderInputs(); toast('Data file renamed to ' + Object.keys(draft.files).filter(n => sheetName(n) !== n).join(', ') + ', as your code opens it'); }
    // the question's data is given under whatever name the code opens (like files beside the program in Code::Blocks)
    const { files, aliases } = resolveInputs(code, check ? Object.fromEntries(sp.inputs.map(f => [f.name, f.content])) : { ...draft.files });
    const kbd = readsKeyboard(code) ? stdin : '';
    let res;
    try {
      res = await run({ name: sp ? sp.source : 'main.f90', source: code, files, stdin: kbd, expected: sp ? sp.expected.map(e => e.name) : [] });
      res.aliases = aliases;
    } catch (err) {
      if (dead) return;
      setBusy(false); sound.error(); toast(err.message);
      if (sid !== id) return;
      $('.pane[data-o=print]').innerHTML = `<p class="empty">${esc(err.message)}</p>`; setOut('print');
      return;
    }
    if (dead) return;
    res.errors.forEach(e => { e.hint = hint(e.msg); });
    let v = check ? evaluate(sp, Q[sid], res) : null;
    if (check && v.pass) v = await deeper(sid, sp, code, res, v);
    if (dead) return;
    setBusy(false);
    if (check) {
      const first = v.pass && !(store.progress()[sid] || {}).pass;
      store.mark(sid, v.pass);
      if (first && sid === id) celebrate();
      store.addSave(sid, { label: 'Check: ' + v.title, code, stdin, verdict: { pass: v.pass, title: v.title }, auto: true });
    }
    if (sid !== id) { renderList(); toast((check ? 'Check' : 'Run') + ' of ' + (sp ? label(sid) : 'the playground') + ' finished: ' + (v ? v.title : res.ok ? 'done' : 'not built') + '. It is in that question\'s Saves.'); return; }
    last = res; deckFor = ''; verdict = v;
    ed.marks(res.errors);
    if (check) { renderList(); infoTabs(); }
    printPaper(res); renderFiles(res); renderBuild(res);
    if (outTab === 'graph') renderDeck();
    if (!res.ok) { sound.error(); setOut('build'); }
    else if (check) { verdict.pass ? sound.pass() : sound.fail(); setOut(verdict.pass || !verdict.details.length ? 'print' : 'files'); }
    else { if (res.code !== 0) sound.fail(); setOut('print'); }
    if (innerWidth <= 760) $('.mtabs [data-m=code]').click();
  }
  // first pass of a question: a short burst of paper confetti and the running total
  function celebrate() {
    const done = Object.values(store.progress()).filter(x => x.pass).length, all = Object.keys(P).length;
    setTimeout(() => toast(done === all ? 'Every question passed. Well done!' : 'First pass on ' + label(id) + '. ' + done + ' of ' + all + ' done.'), 400);
    if (reduced()) return;
    const c = document.createElement('div'); c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
    const cols = ['var(--accent)', 'var(--card)', 'var(--good)', 'var(--syn-type)', 'var(--warn)'];
    c.innerHTML = Array.from({ length: 46 }, (_, i) => `<i style="--x:${(Math.random() * 2 - 1) * 46}vw;--y:${-30 - Math.random() * 45}vh;--r:${Math.random() * 720 - 360}deg;--d:${Math.random() * 160}ms;left:${40 + Math.random() * 20}%;background:${cols[i % cols.length]}"></i>`).join('');
    document.body.appendChild(c); setTimeout(() => c.remove(), 1900);
  }
  // the output matched: now make sure the code itself answers the question
  async function deeper(sid, sp, code, res, v) {
    const issues = codeIssues(sid, code, sp, Q[sid]);
    if (issues.length) return { pass: false, level: 'rules', title: 'Right output, code not finished', summary: issues.join(' '), details: [], issues };
    const hid = HIDDEN[sid];
    if (!hid || !readsFile(code)) return v;
    try {
      const { files } = resolveInputs(code, { ...Object.fromEntries(sp.inputs.map(f => [f.name, f.content])), ...hid.files });
      const r2 = await run({ name: sp.source, source: code, files, stdin: readsKeyboard(code) ? draft.stdin : '', expected: sp.expected.map(e => e.name) });
      if (!r2.ok || r2.timedOut) return v;   // a network or service problem is not the student's fault
      if (r2.code !== 0) return { pass: false, level: 'hidden', title: 'Fails on other data', summary: 'Check also runs your code on a second, secret input file. There it stopped with a runtime error, so it only works for the sheet\'s data.', details: [] };
      const h = hiddenOk(sp, res, r2, hid);
      if (!h.ok) return { pass: false, level: 'hidden', title: 'Fails on other data', summary: 'Check also runs your code on a second, secret input file. ' + h.why, details: [] };
      return { ...v, summary: v.summary + ' It also gave the right answers on a secret second input.' };
    } catch { return v; }
  }
  /* ---------- free AI review (advice only; Check decides pass or fail) ---------- */
  async function aiReview(btn) {
    if (!p || !last) return;
    const plain = h => String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&\w+;/g, ' ');
    const output = [last.stdout ? 'Screen:\n' + last.stdout : '', ...(last.outputs || []).map(o => o.name + ':\n' + o.content)].join('\n\n');
    const body = { question: Q[id].t + '\n' + plain(Q[id].h), code: ed.value, output, verdict: verdict ? verdict.title + '. ' + verdict.summary : '', lang };
    const box = document.createElement('div'); box.className = 'ai-box'; box.innerHTML = '<p class="muted">Asking the AI tutor. This takes a few seconds.</p>';
    $('.ai-box')?.remove(); btn.closest('.verdict').after(box); btn.disabled = true;
    let r;
    try {
      const own = store.get('aikey', '');
      if (!own) forgetUsage();
      r = own ? await callGemini(own, buildPrompt(body)) : await fetch('/api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
    } catch { r = { ok: false, error: 'error' }; }
    btn.disabled = false;
    if (!r.ok) {
      const why = { nokey: 'The AI tutor is not switched on for this site yet.', quota: 'The free AI has used up its requests for today. It resets tomorrow.', busy: 'You asked many times this hour. Try again later.', badkey: 'Your AI key was not accepted.' }[r.error] || 'The AI tutor could not be reached.';
      box.innerHTML = `<p>${esc(why)} You can use your own free Google AI key: it costs nothing and has its own daily limit.</p><div class="v-act"><button class="btn sm" data-go="aikey">${icon('Sparkles', 14)}Add my free key</button></div>`;
      return;
    }
    const v = r.review || {}, word = { correct: 'Looks correct', partly: 'Partly right', wrong: 'Something is wrong' }[v.verdict] || 'AI review';
    box.innerHTML = `<h3>${icon('Sparkles', 16)}${esc(word)}</h3>${(v.problems || []).slice(0, 2).map(x => `<p>${esc(x)}</p>`).join('')}`;
  }
  async function aiKey() {
    const k = await ask({ title: 'Your free AI key', text: 'Open aistudio.google.com/apikey, sign in with Google, press Create API key, and paste it here. It is free and stays only in this browser. Leave it empty to remove it.', input: store.get('aikey', ''), ok: 'Save', allowEmpty: true });
    if (k == null) return;
    store.set('aikey', k.trim()); toast(k.trim() ? 'Key saved. Press Ask AI to review again.' : 'Key removed');
  }
  function doRun() { exec('run'); }
  function doCheck() { if (p) exec('check'); else toast('The playground has no answer to check. Use Run.'); }
  $('#b-run').onclick = doRun;
  $('#b-check').onclick = doCheck;
  $('#b-save').onclick = saveVersion;

  /* ---------- menu ---------- */
  const menu = $('#b-menu'), more = $('#b-more');
  const closeMenu = () => { menu.classList.remove('open'); more.setAttribute('aria-expanded', 'false'); };
  more.onclick = e => { e.stopPropagation(); const o = menu.classList.toggle('open'); more.setAttribute('aria-expanded', o); if (o) { sound.click(); menu.querySelector('button:not([hidden])').focus(); } };
  document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeMenu(); });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); more.focus(); } });
  menu.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { closeMenu(); menuAct(b.dataset.act); } });
  async function loadExample(xid) {
    const x = EXAMPLES.find(e => e.id === xid); if (!x) return;
    if (ed.value.trim() && ed.value !== PLAY && !EXAMPLES.some(e => e.code === ed.value)) store.addSave(id, { label: 'Before loading ' + x.t, code: ed.value, stdin: draft.stdin, auto: true });
    ed.value = x.code; draft.code = x.code; draft.stdin = x.stdin; persist(); renderInputs(); infoTabs(); sound.whoosh();
    if (innerWidth <= 760) $('.mtabs [data-m=code]')?.click();
    toast(x.try);
    exec('run');
  }
  async function menuAct(a) {
    if (a === 'save') return saveVersion();
    if (a === 'share') {
      const url = shareUrl(ed.value, draft.stdin);
      if (url.length > 8000) return toast('This program is too long for a link. Download a backup instead.');
      try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'My Fortran program', url }); else { await navigator.clipboard.writeText(url); toast('Link copied. Paste it to a friend.'); } }
      catch (err) { if (err && err.name !== 'AbortError') ask({ title: 'Share link', text: 'Copy this link:', input: url, ok: 'Close', cancel: null }); }
      return;
    }
    if (a === 'reset') {
      if (!await ask({ title: 'Start over?', text: 'Your current code is saved in Saves first, so nothing is lost.', ok: 'Start over' })) return;
      store.addSave(id, { label: 'Before starting over', code: ed.value, stdin: draft.stdin, auto: true });
      store.del(draftKey(id)); draft = loadDraft(id); ed.value = draft.code; renderInputs(); infoTabs(); sound.whoosh();
    }
    if (a === 'solution' && p) {
      if (!await ask({ title: 'Load the sheet\'s solution?', text: 'Try it yourself first: you learn more from a wrong answer than from a copied one. Your code is saved in Saves first.', ok: 'Load it' })) return;
      store.addSave(id, { label: 'Before loading the solution', code: ed.value, stdin: draft.stdin, auto: true });
      ed.value = p.solution; draft.code = p.solution; persist(); infoTabs(); sound.whoosh(); toast('Solution loaded. Press F8 to check it.');
    }
    if (a === 'dlcode') {
      const n = (p ? id : 'playground') + '.f90', u = document.createElement('a');
      u.href = URL.createObjectURL(new Blob([ed.value], { type: 'text/plain' })); u.download = n; u.click();
      setTimeout(() => URL.revokeObjectURL(u.href), 2000); toast('Downloaded ' + n + '. Open it in Code::Blocks.');
    }
    if (a === 'pdf') {
      const sections = [{ heading: (p ? id : 'playground') + '.f90', text: ed.value, numbers: true }];
      if ((draft.stdin || '').trim()) sections.push({ heading: 'Keyboard input', text: draft.stdin, numbers: false });
      if (last && last.ok && (last.stdout || '').trim()) sections.push({ heading: 'Output on the screen', text: last.stdout, numbers: false });
      for (const o of (last && last.ok && last.outputs) || []) sections.push({ heading: 'File written: ' + o.name, text: o.content, numbers: false });
      const title = p ? label(id) + ' ' + Q[id].t : 'Playground';
      const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      const u = document.createElement('a'), n = (p ? id : 'playground') + '.pdf';
      u.href = URL.createObjectURL(makePdf({ title, sub: 'AMTH 250 - ' + day, sections })); u.download = n; u.click();
      setTimeout(() => URL.revokeObjectURL(u.href), 2000); toast('Downloaded ' + n + (last && last.ok ? ', with the output' : '. Run first to include the output.'));
    }
    if (a === 'backup') { store.backup(); toast('Backup downloaded'); }
    if (a === 'restore') {
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
      f.onchange = async () => {
        try { const n = await store.restore(f.files[0]); toast('Loaded ' + n + ' items from the backup'); draft = loadDraft(id); ed.value = draft.code; renderList(); renderInputs(); infoTabs(); }
        catch (err) { toast(err.message || 'That file could not be read'); }
      };
      f.click();
    }
    if (a === 'bigger' || a === 'smaller') { codeSize(a === 'bigger' ? 1 : -1); return; }
    if (a === 'keys') ask({ title: 'Keyboard shortcuts', text: 'F9 or Ctrl+Enter: run.  F8 or Ctrl+Shift+Enter: check.  Ctrl+S: save a version.  Ctrl+/: comment a line.  Ctrl+F: find.  Ctrl+Z: undo.', ok: 'Close', cancel: null });
  }

  /* ---------- sound ---------- */
  $('#b-sound').onclick = () => sound.set(!sound.on);
  sound.onChange(on => { const b = $('#b-sound'); if (!b) return; b.setAttribute('aria-pressed', on); b.innerHTML = icon(on ? 'Volume2' : 'VolumeX'); toast(on ? 'Sound on' : 'Sound off'); });

  const onKey = e => {
    if (e.target.closest && e.target.closest('.cm-editor')) return;
    if (e.key === 'F9' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.shiftKey)) { e.preventDefault(); doRun(); }
    else if (e.key === 'F8' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.shiftKey)) { e.preventDefault(); doCheck(); }
    else if (e.key.toLowerCase() === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveVersion(); }
  };
  document.addEventListener('keydown', onKey);

  /* ---------- open a question ---------- */
  function open(nid) {
    if (!(nid === 'play' || P[nid])) nid = 'play';
    if (id && draft) store.set(draftKey(id), draft);
    id = nid; p = P[id] || null; draft = loadDraft(id); last = null; verdict = null; deckFor = ''; hints = 1;
    ed.load(draft.code);
    $('#b-qid').textContent = p ? label(id) : '';
    $('#b-title').textContent = p ? Q[id].t : 'Playground';
    document.title = (p ? label(id) + ' ' + Q[id].t : 'Playground') + ': Fortran Deck';
    $('#b-check').hidden = !p;
    $$('.q-only', menu).forEach(b => { b.hidden = !p; });
    $$('.p-only', menu).forEach(b => { b.hidden = !!p; });
    $('.mtabs [data-m=info]').textContent = p ? 'Question' : 'Examples';
    const shared = !p && readShared(location.hash);
    if (shared) {
      if (ed.value.trim() && ed.value !== shared.code) store.addSave(id, { label: 'Before opening a shared link', code: ed.value, stdin: draft.stdin, auto: true });
      draft = { code: shared.code, stdin: shared.stdin, files: {} }; ed.load(draft.code); persist();
      history.replaceState(null, '', '#/play');
      setTimeout(() => toast('Opened a shared program. Press Run.'), 300);
    }
    renderList(); infoTabs(); renderInputs(); printPaper(null); renderFiles(null); renderBuild(null);
    if (outTab === 'graph') renderDeck();
    const cur = $('#b-list [aria-current]'); cur && cur.scrollIntoView({ block: 'nearest' });
  }
  codeSize(0);
  open(startId);
  return { open, destroy() { dead = true; document.removeEventListener('keydown', onKey); if (id && draft) store.set(draftKey(id), draft); } };
}

const readsKeyboard = code => code.split('\n').some(l => /^\s*read\s*(\(\s*(\*|5)\s*[,)]|\*\s*,)/i.test(l.replace(/!.*$/, '')));
const AUTHOR = 'Jayanta Datta', AUTHOR_URL = 'https://github.com/Jayantadatta';
const KEYS = [['Tab', '    '], ['(', '(|)'], [')', ')'], ['*', '*'], ['=', ' = '], ['::', ' :: '], ["'", "'|'"], [',', ', '], ['/', '/'], ['+', ' + '], ['-', ' - '], ['**', '**'], ['.', '.'],
  ['do', 'do i = 1, |\n'], ['end do', 'end do\n'], ['if', 'if (|) then\n'], ['end if', 'end if\n'], ['print', 'print *, |'], ['read', 'read(*,*) |'], ['write', 'write(20,*) |']];
function codeSize(step) {
  const s = Math.max(11, Math.min(22, store.get('size', innerWidth <= 760 ? 14 : 14.5) + step));
  store.set('size', s); document.documentElement.style.setProperty('--code-size', s + 'px');
  if (step) toast('Code text ' + s + ' px');
}
export { AUTHOR, AUTHOR_URL };
export const MARK = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 5h21a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10z" fill="var(--card)"/><g fill="var(--bg)"><rect x="8" y="9" width="2" height="4"/><rect x="13" y="15" width="2" height="4"/><rect x="18" y="9" width="2" height="4"/><rect x="18" y="20" width="2" height="4"/><rect x="23" y="15" width="2" height="4"/></g><rect x="27" y="5" width="3" height="22" fill="var(--accent)"/></svg>`;
export { P, Q, label };
