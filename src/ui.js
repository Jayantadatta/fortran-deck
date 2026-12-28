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
export function ask({ title, text = '', input = null, area = null, ok = 'OK', cancel = 'Cancel', allowEmpty = false }) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${input !== null ? `<label class="sr" for="dlg-in">${esc(title)}</label><input type="text" id="dlg-in" value="${esc(input)}" autocomplete="off">` : ''}${area !== null ? `<label class="sr" for="dlg-in">${esc(title)}</label><textarea id="dlg-in" rows="5" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(area.placeholder || '')}">${esc(area.value || '')}</textarea>` : ''}
      <div class="row">${cancel ? `<button class="btn ghost" value="cancel" type="submit">${esc(cancel)}</button>` : ''}<button class="btn primary" value="ok" type="submit">${esc(ok)}</button></div></form>`;
    document.body.appendChild(d);
    const inp = d.querySelector('#dlg-in');
    d.addEventListener('close', () => {
      const v = d.returnValue === 'ok' ? (inp ? (area !== null ? inp.value.replace(/\s+$/, '') : inp.value.trim()) : true) : null;
      d.remove(); res(v === '' && !allowEmpty ? null : v);
    });
    d.showModal();
    if (inp) { inp.focus(); if (area === null) inp.select(); } else d.querySelector('.btn.primary').focus();
  });
}

const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const when = t => fmt.format(new Date(t));
