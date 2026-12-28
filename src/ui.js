// Small shared helpers: escaping, toast, dialogs, dates.
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let tt = 0;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600);
}

// ask({ title, text, input, ok, cancel, danger }) -> resolves to the typed text, true, or null when cancelled
export function ask({ title, text = '', input = null, ok = 'OK', cancel = 'Cancel' }) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${input !== null ? `<label class="sr" for="dlg-in">${esc(title)}</label><input type="text" id="dlg-in" value="${esc(input)}" autocomplete="off">` : ''}
      <div class="row">${cancel ? `<button class="btn ghost" value="cancel" type="submit">${esc(cancel)}</button>` : ''}<button class="btn primary" value="ok" type="submit">${esc(ok)}</button></div></form>`;
    document.body.appendChild(d);
    const inp = d.querySelector('input');
    d.addEventListener('close', () => {
      const v = d.returnValue === 'ok' ? (inp ? inp.value.trim() : true) : null;
      d.remove(); res(v === '' ? null : v);
    });
    d.showModal();
    if (inp) { inp.focus(); inp.select(); } else d.querySelector('.btn.primary').focus();
  });
}

const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const when = t => fmt.format(new Date(t));
