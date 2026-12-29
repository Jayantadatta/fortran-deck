// CodeMirror 6 editor with Fortran highlighting, error marks from gfortran and keypunch sounds.
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, rectangularSelection } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
import { StreamLanguage, HighlightStyle, syntaxHighlighting, indentOnInput, bracketMatching, indentUnit } from '@codemirror/language';
import { fortran } from '@codemirror/legacy-modes/mode/fortran';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { closeBrackets, closeBracketsKeymap, autocompletion } from '@codemirror/autocomplete';
import { linter, lintGutter, setDiagnostics } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';
import { sound } from './sound.js';

const theme = EditorView.theme({
  '&': { color: 'var(--code-ink)', backgroundColor: 'var(--code-bg)', height: '100%', fontSize: 'var(--code-size)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65' },
  '.cm-content': { caretColor: 'var(--accent)', padding: '12px 0' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-gutters': { backgroundColor: 'var(--code-bg)', color: 'var(--code-gutter)', border: 'none' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--code-ink)' },
  '.cm-activeLine': { backgroundColor: 'var(--code-line)' },
  // selection: a clear calm blue, so it is plain how far you have selected or copied
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'rgba(96, 144, 214, 0.42) !important' },
  '.cm-content ::selection': { backgroundColor: 'rgba(96, 144, 214, 0.42) !important', color: 'inherit' },
  '.cm-selectionMatch': { backgroundColor: 'rgba(96, 144, 214, 0.16)' },
  '.cm-matchingBracket': { backgroundColor: 'var(--code-select)', outline: 'none' },
  '.cm-tooltip': { backgroundColor: 'var(--surface-3)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: '8px' },
  '.cm-tooltip-lint': { fontFamily: 'var(--font-sans)', fontSize: '13px' },
  '.cm-diagnostic': { padding: '6px 10px' },
  '.cm-diagnostic-error': { borderLeftColor: 'var(--bad)' },
  '.cm-diagnostic-warning': { borderLeftColor: 'var(--warn)' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--bad)', textUnderlineOffset: '4px' },
  '.cm-panels': { backgroundColor: 'var(--surface-2)', color: 'var(--ink)' },
  '.cm-searchMatch': { backgroundColor: 'var(--code-select)' },
}, { dark: true });

const highlight = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--syn-key)', fontWeight: '500' },
  { tag: [t.standard(t.variableName), t.function(t.variableName)], color: 'var(--syn-fn)' },
  { tag: [t.number, t.bool, t.atom], color: 'var(--syn-num)' },
  { tag: t.string, color: 'var(--syn-str)' },
  { tag: t.comment, color: 'var(--syn-com)' },
  { tag: [t.operator, t.punctuation], color: 'var(--code-punct)' },
  { tag: t.typeName, color: 'var(--syn-type)' },
]);

const WORDS = ('program end implicit none integer real character logical complex parameter dimension allocatable intent in out inout ' +
  'do while if then else elseif endif enddo exit cycle stop return call subroutine function contains module use recursive result ' +
  'open close read write print format file status unit iostat abs sqrt exp log log10 sin cos tan atan mod modulo max min sum product ' +
  'maxval minval maxloc minloc size int nint real dble float floor ceiling trim adjustl len len_trim random_number random_seed matmul transpose dot_product').split(' ');
function complete(ctx) {
  const w = ctx.matchBefore(/[a-z_][\w]*/i);
  if (!w || (w.to - w.from < 2 && !ctx.explicit)) return null;
  return { from: w.from, options: WORDS.map(label => ({ label, type: 'keyword' })), validFor: /^\w*$/ };
}


// Fortran-aware Enter: indent after do / if ... then / else / program / subroutine / function / select,
// and pull "end ..." / "else" back to the level of the line that opened the block.
const OPENS = /^\s*(?:\w+\s*:\s*)?(?:do\b|if\b.*\bthen\s*$|else\b|elseif\b|select\b|case\b|program\b|module\b|contains\b|(?:(?:recursive|pure|elemental|integer|real|logical|double\s+precision|complex|character)\b[^!]*)?(?:subroutine|function)\b|type\s+\w|where\b.*[^)]\s*$|interface\b)/i;
const CLOSES = /^\s*(?:end\b|else\b|elseif\b|case\b|contains\b)/i;
const ind = l => /^\s*/.exec(l)[0].length;
// indent of the line that opened the block a closing line (end / else) belongs to
function blockIndent(st, lineNo) {
  let depth = 0;
  for (let n = lineNo - 1; n >= 1; n--) {
    const t = st.doc.line(n).text.replace(/!.*$/, '');
    if (!t.trim()) continue;
    if (/^\s*end\b/i.test(t)) { depth++; continue; }
    if (OPENS.test(t) && !/^\s*(else|elseif|case|contains)\b/i.test(t)) { if (depth === 0) return ind(t); depth--; }
  }
  return null;
}
// snap "end do", "end if", "else" ... back to their block as soon as they are typed
const snapClose = EditorView.updateListener.of(u => {
  if (!u.docChanged || !u.transactions.some(t => t.isUserEvent('input.type'))) return;
  const st = u.state, r = st.selection.main, line = st.doc.lineAt(r.head);
  if (!/^\s*(end\s*(do|if|program|subroutine|function|select|module|where|interface)|else|end)\s*$/i.test(line.text)) return;
  const target = blockIndent(st, line.number), cur = ind(line.text);
  if (target == null || target === cur) return;
  queueMicrotask(() => u.view.dispatch({ changes: { from: line.from, to: line.from + cur, insert: ' '.repeat(target) } }));
});
function fortranEnter(view) {
  const st = view.state, r = st.selection.main;
  if (!r.empty) return false;
  const line = st.doc.lineAt(r.head), code = line.text.slice(0, r.head - line.from).replace(/!.*$/, '');
  let base = ind(line.text);
  let text = line.text;
  // dedent the line just finished if it closes a block
  const changes = [];
  if (CLOSES.test(code) && line.number > 1) {
    const target = blockIndent(st, line.number);
    if (target != null && target !== base) { changes.push({ from: line.from, to: line.from + base, insert: ' '.repeat(target) }); base = target; }
  }
  const opens = OPENS.test(code) && !/^\s*end\b/i.test(code) && !/^\s*do\s+while\b.*\bend\s+do/i.test(code);
  const next = base + (opens ? 4 : 0);
  const shift = changes.length ? changes[0].insert.length - (changes[0].to - changes[0].from) : 0;
  changes.push({ from: r.head, insert: '\n' + ' '.repeat(next) });
  view.dispatch({ changes, selection: { anchor: r.head + shift + 1 + next }, scrollIntoView: true, userEvent: 'input' });
  return true;
}

let lastKeySound = 0;
export function createEditor(parent, { doc = '', onChange, onRun, onCheck, onSave, onCopy } = {}) {
  let view;
  const readOnly = new Compartment();
  const extensions = [
        lineNumbers(), highlightActiveLineGutter(), history(), drawSelection(), rectangularSelection(), indentOnInput(), bracketMatching(), closeBrackets(),
        highlightActiveLine(), highlightSelectionMatches(), lintGutter(), linter(null), autocompletion({ override: [complete], icons: false, selectOnOpen: false }),
        indentUnit.of('    '), StreamLanguage.define(fortran), syntaxHighlighting(highlight), theme, readOnly.of(EditorState.readOnly.of(false)),
        keymap.of([
          { key: 'F9', preventDefault: true, run: () => (onRun && onRun(), true) },
          { key: 'Mod-Enter', preventDefault: true, run: () => (onRun && onRun(), true) },
          { key: 'F8', preventDefault: true, run: () => (onCheck && onCheck(), true) },
          { key: 'Shift-Mod-Enter', preventDefault: true, run: () => (onCheck && onCheck(), true) },
          { key: 'Mod-s', preventDefault: true, run: () => (onSave && onSave(), true) },
          { key: 'Mod-/', run: toggleComment },
          { key: 'Enter', run: fortranEnter },
          ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab,
        ]),
        snapClose,
        EditorView.updateListener.of(u => {
          if (!u.docChanged || Date.now() - lastKeySound < 120) return;
          for (const tr of u.transactions) {
            if (tr.isUserEvent('input.type')) { let ins = ''; tr.changes.iterChanges((a, b, c, d, t) => { ins += t.toString(); }); sound.key(ins.includes('\n') ? 'enter' : ins === ' ' ? 'space' : 'char'); return; }
            if (tr.isUserEvent('delete')) { sound.key('back'); return; }
          }
        }),
        EditorView.updateListener.of(u => { if (u.docChanged && onChange) onChange(u.state.doc.toString()); }),
        EditorView.domEventHandlers({
          copy() {
            const r = view.state.selection.main; if (r.empty) return false;
            const n = view.state.doc.lineAt(r.to).number - view.state.doc.lineAt(r.from).number + 1;
            onCopy && onCopy(n);
            return false;
          },
          keydown(e) {
            if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
            const k = e.key;
            if (k === 'Enter') sound.key('enter'); else if (k === ' ') sound.key('space'); else if (k === 'Backspace' || k === 'Delete') sound.key('back'); else if (k.length === 1) sound.key(); else return false;
            lastKeySound = Date.now();
            return false;
          },
        }),
        EditorView.contentAttributes.of({ 'aria-label': 'Fortran code editor', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
  ];
  view = new EditorView({ parent, state: EditorState.create({ doc, extensions }) });
  return {
    view,
    get value() { return view.state.doc.toString(); },
    set value(v) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v }, selection: { anchor: 0 } }); view.dispatch(setDiagnostics(view.state, [])); },
    load(v) { view.setState(EditorState.create({ doc: v, extensions })); },   // a fresh editor: undo cannot reach the previous question
    setReadOnly(on) { view.dispatch({ effects: readOnly.reconfigure(EditorState.readOnly.of(on)) }); },
    focus() { view.focus(); },
    insert(text) {   // type text at the cursor (phone key bar); "|" marks where the cursor ends up
      const at = text.indexOf('|'), ins = text.replace('|', ''), r = view.state.selection.main;
      view.dispatch({ changes: { from: r.from, to: r.to, insert: ins }, selection: { anchor: r.from + (at < 0 ? ins.length : at) }, scrollIntoView: true });
      view.focus();
    },
    marks(errors) {
      const doc = view.state.doc;
      const ds = errors.filter(e => e.line >= 1 && e.line <= doc.lines).map(e => {
        const l = doc.line(e.line); const from = Math.min(l.from + Math.max(0, e.col - 1), l.to);
        return { from, to: Math.max(from + 1, l.to) > doc.length ? doc.length : Math.max(from + 1, l.to), severity: e.type === 'warning' ? 'warning' : 'error', message: e.msg + (e.hint ? '\n' + e.hint : '') };
      });
      view.dispatch(setDiagnostics(view.state, ds));
    },
    goto(line) {
      const doc = view.state.doc; if (line < 1 || line > doc.lines) return;
      const l = doc.line(line); view.dispatch({ selection: { anchor: l.from }, scrollIntoView: true }); view.focus();
    },
  };
}
