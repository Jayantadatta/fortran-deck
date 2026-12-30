// A small PDF maker for code: A4 pages, Courier, line numbers, page footers. No library needed.
// makePdf({ title, sub, sections: [{ heading, text, numbers }] }) returns a Blob.
const W = 595, H = 842, M = 42, SIZE = 9, LEAD = 11.6, COLS = 90;

const clean = s => s.replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
  .replace(/[^\n\x20-\x7e\xa0-\xff]/g, '?');                 // the built-in fonts only know Latin-1
const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export function makePdf({ title, sub = '', sections }) {
  // lay out every line as [font, size, x, text, gapBefore]
  const rows = [['B', 15, M, clean(title), 0]];
  if (sub) rows.push(['R', 9, M, clean(sub), 4]);
  for (const s of sections) {
    rows.push(['B', 11, M, clean(s.heading), 18]);
    const lines = clean(s.text).replace(/\n+$/, '').split('\n');
    const w = String(lines.length).length;
    lines.forEach((l, i) => {
      const lead = s.numbers ? String(i + 1).padStart(w) + '  ' : '';
      const room = COLS - lead.length;
      for (let k = 0; k === 0 || k < l.length; k += room)
        rows.push(['R', SIZE, M, (k === 0 ? lead : ' '.repeat(lead.length)) + l.slice(k, k + room), 0]);
    });
  }
  // paginate
  const pages = []; let cur = [], y = H - M;
  for (const [f, sz, x, t, gap] of rows) {
    const h = (sz > SIZE ? sz * 1.35 : LEAD) + gap;
    if (y - h < M + 24 && cur.length) { pages.push(cur); cur = []; y = H - M; }
    y -= cur.length ? h : sz;
    cur.push(`BT /${f} ${sz} Tf ${x} ${y.toFixed(1)} Td (${esc(t)}) Tj ET`);
  }
  pages.push(cur);
  // write the file: catalog, pages, two fonts, then a page and a content stream per page
  const objs = [], n = pages.length;
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((ops, i) => {
    const foot = `0.45 g BT /R 8 Tf ${M} 24 Td (${esc(clean(title))} - Fortran Deck, fortran-deck.vercel.app) Tj ET BT /R 8 Tf ${W - M - 60} 24 Td (page ${i + 1} of ${n}) Tj ET 0 g`;
    const body = ops.join('\n') + '\n' + foot;
    objs[5 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`;
    objs[6 + i * 2] = `<< /Length ${body.length} >>\nstream\n${body}\nendstream`;
  });
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const xref = [];
  for (let i = 1; i < objs.length; i++) { xref[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const at = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${xref.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
}
