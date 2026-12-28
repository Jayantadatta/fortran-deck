// Graph tab: finds the biggest table of numbers in the program's output and draws it.
const NUM = /(?<![\w.|])[-+]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][-+]?\d+)?(?![\w(])/g;
const rowNums = l => (l.match(NUM) || []).map(t => parseFloat(t.replace(/d/i, 'e'))).filter(isFinite);

// the longest run of lines with the same count of numbers (a missing last value is allowed)
export function findTable(text) {
  const L = text.replace(/\r/g, '').split('\n');
  let best = null;
  for (let i = 0; i < L.length; i++) {
    const k = rowNums(L[i]).length; if (!k) continue;
    for (const kk of [k, k + 1]) {
      const rows = []; let j = i;
      while (j < L.length) { const r = rowNums(L[j]); if (r.length === kk) rows.push(r); else if (r.length === kk - 1 && kk > 2 && j === i) rows.push([...r, NaN]); else break; j++; }
      if (rows.length >= 4 && (!best || rows.length * Math.min(kk, 4) > best.rows.length * Math.min(best.k, 4))) best = { rows, k: kk, at: i };
    }
  }
  if (!best) return null;
  // column names from the line above, when it splits into the right count
  const head = (L[best.at - 1] || '').trim();
  let names = null;
  for (const sp of [/\s{2,}/, /\s+/]) { const t = head.split(sp).filter(Boolean); if (t.length === best.k && /[A-Za-z]/.test(head) && !/[?!:]\s*$/.test(head) && t.every(x => x.length <= 24) && rowNums(head).length < best.k) { names = t; break; } }
  return { rows: best.rows, k: best.k, names: names || Array.from({ length: best.k }, (_, i) => 'column ' + (i + 1)) };
}

const COLORS = ['var(--accent)', 'var(--syn-type)', 'var(--good)', 'var(--warn)', 'var(--card)', 'var(--ink-2)'];
const fmt = v => { const a = Math.abs(v); return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(1) : String(+v.toPrecision(4)); };

export function renderGraph(box, sources, reduced) {
  let pick = null;
  for (const s of sources) { const t = findTable(s.text || ''); if (t && (!pick || t.rows.length * t.k > pick.t.rows.length * pick.t.k)) pick = { t, name: s.name }; }
  if (!pick) { box.innerHTML = `<p class="empty">No table of numbers to draw yet. Print a few rows of numbers, for example <code>print *, i, x, f(x)</code> inside a loop, then Run. The playground's examples work too.</p>`; return; }
  const { t, name } = pick, cols = t.rows[0].map((_, j) => t.rows.map(r => r[j]));
  const inc = cols[0].every((v, i) => i === 0 || v > cols[0][i - 1]);
  const xs = inc && t.k > 1 ? cols[0] : t.rows.map((_, i) => i + 1), xName = inc && t.k > 1 ? t.names[0] : 'row';
  const series = (inc && t.k > 1 ? cols.slice(1) : cols).map((v, i) => ({ v, name: t.names[i + (inc && t.k > 1 ? 1 : 0)], c: COLORS[i % COLORS.length] })).filter(s => new Set(s.v.filter(isFinite)).size > 1).slice(0, 6);
  if (!series.length) { box.innerHTML = '<p class="empty">The numbers in the output do not change, so there is nothing to draw.</p>'; return; }
  let on = new Set([series.length - 1]);
  box.innerHTML = `<div class="graph"><div class="g-top"><span class="muted">From ${name}: ${t.rows.length} rows</span><div class="chips" role="group" aria-label="Columns to draw">${series.map((s, i) => `<button class="chip" data-s="${i}" style="--c:${s.c}">${s.name}</button>`).join('')}</div></div><div class="g-plot"></div></div>`;
  const plot = box.querySelector('.g-plot');
  const draw = () => {
    box.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', on.has(+b.dataset.s)));
    const shown = series.filter((_, i) => on.has(i)), all = shown.flatMap(s => s.v).filter(isFinite);
    const log = all.length && all.every(v => v > 0) && Math.max(...all) / Math.min(...all) > 1000;
    const Y = v => log ? Math.log10(v) : v, ys = all.map(Y);
    let y0 = Math.min(...ys), y1 = Math.max(...ys); if (y0 === y1) { y0 -= 1; y1 += 1; }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), W = Math.round(Math.max(320, Math.min(640, plot.clientWidth || 600))), H = Math.round(W < 480 ? 220 : 260), l = 58, r = 14, tp = 14, b = 34;
    const px = x => l + (x - x0) / (x1 - x0 || 1) * (W - l - r), py = y => tp + (1 - (Y(y) - y0) / (y1 - y0)) * (H - tp - b);
    const ticks = [0, 0.5, 1].map(f => y0 + f * (y1 - y0));
    const grid = ticks.map(v => `<line x1="${l}" x2="${W - r}" y1="${tp + (1 - (v - y0) / (y1 - y0)) * (H - tp - b)}" y2="${tp + (1 - (v - y0) / (y1 - y0)) * (H - tp - b)}" class="g-grid"/><text x="${l - 6}" y="${tp + (1 - (v - y0) / (y1 - y0)) * (H - tp - b) + 4}" class="g-yl">${fmt(log ? 10 ** v : v)}</text>`).join('');
    const lines = shown.map(s => {
      const pts = s.v.map((v, i) => isFinite(v) ? [px(xs[i]), py(v), v, xs[i]] : null).filter(Boolean);
      return `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" class="g-line${reduced ? '' : ' g-draw'}" style="stroke:${s.c}" pathLength="1"/>` +
        (pts.length <= 60 ? pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" style="fill:${s.c}"><title>${s.name} = ${fmt(p[2])} at ${xName} = ${fmt(p[3])}</title></circle>`).join('') : '');
    }).join('');
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Graph of ${shown.map(s => s.name).join(', ')} against ${xName}">${grid}<line x1="${l}" x2="${W - r}" y1="${H - b}" y2="${H - b}" class="g-ax"/>${lines}
      <text x="${l}" y="${H - 10}" class="g-xl">${fmt(x0)}</text><text x="${W - r}" y="${H - 10}" class="g-xl" text-anchor="end">${fmt(x1)}</text><text x="${(l + W - r) / 2}" y="${H - 10}" class="g-xl" text-anchor="middle">${xName}${log ? '  (log scale)' : ''}</text></svg>`;
  };
  box.querySelector('.chips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; const i = +c.dataset.s; if (on.has(i) && on.size > 1) on.delete(i); else on.add(i); draw(); });
  draw();
}
