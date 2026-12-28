// 80-column punch cards with real IBM 029 hole codes: each column holds one character of a code line.
// Rows top to bottom: 12, 11, 0, 1 ... 9.
const ROWS = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const SPECIAL = {
  '&': [12], '+': [12, 6, 8], '-': [11], '/': [0, 1], '.': [12, 3, 8], '(': [12, 5, 8], ')': [11, 5, 8], ',': [0, 3, 8],
  '=': [6, 8], "'": [5, 8], '"': [7, 8], '*': [11, 4, 8], ':': [2, 8], '<': [12, 4, 8], '>': [0, 6, 8], '!': [11, 2, 8],
  ';': [11, 6, 8], '%': [0, 4, 8], '_': [0, 5, 8], '?': [0, 7, 8], '#': [3, 8], '@': [4, 8], '$': [11, 3, 8], '[': [12, 2, 8], ']': [11, 7, 8],
};
export function punches(ch) {
  const c = ch.toUpperCase();
  if (c === ' ') return [];
  if (c >= '0' && c <= '9') return [+c];
  if (c >= 'A' && c <= 'I') return [12, c.charCodeAt(0) - 64];
  if (c >= 'J' && c <= 'R') return [11, c.charCodeAt(0) - 73];
  if (c >= 'S' && c <= 'Z') return [0, c.charCodeAt(0) - 81];
  return SPECIAL[c] || [0, 7, 8];
}

// Draws one card. Holes are cut out (transparent), so a 3D card shows light through them.
export function drawCard(canvas, line, opts = {}) {
  const W = canvas.width, H = canvas.height, s = W / 7.375;     // pixels per inch
  const g = canvas.getContext('2d');
  const stock = opts.stock || '#efe4c8', ink = opts.ink || '#2a2418', faint = opts.faint || 'rgba(42,36,24,0.42)';
  g.clearRect(0, 0, W, H);
  g.save();
  // card outline with the top-left corner cut
  const r = 0.09 * s, cut = 0.25 * s;
  g.beginPath();
  g.moveTo(cut, 0); g.lineTo(W - r, 0); g.quadraticCurveTo(W, 0, W, r); g.lineTo(W, H - r); g.quadraticCurveTo(W, H, W - r, H);
  g.lineTo(r, H); g.quadraticCurveTo(0, H, 0, H - r); g.lineTo(0, cut * 0.9); g.closePath();
  g.fillStyle = stock; g.fill();
  g.clip();
  // fibre grain
  g.globalAlpha = 0.05; g.fillStyle = ink;
  for (let i = 0; i < 260; i++) g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 6, 1);
  g.globalAlpha = 1;
  const x0 = 0.251 * s, pitch = 0.087 * s, y12 = 0.25 * s, rowP = 0.25 * s;
  const fs = Math.max(6, pitch * 0.82);
  // printed digits 0..9 on their rows, and column numbers
  g.fillStyle = faint; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `500 ${fs * 0.78}px "IBM Plex Mono", monospace`;
  for (let ri = 2; ri < 12; ri++) for (let c = 0; c < 80; c++) g.fillText(String(ROWS[ri]), x0 + c * pitch, y12 + ri * rowP);
  if (opts.label !== false) {
    g.font = `500 ${fs * 0.5}px "IBM Plex Mono", monospace`;
    for (const c of [0, 9, 19, 29, 39, 49, 59, 69, 79]) g.fillText(String(c + 1), x0 + c * pitch, y12 + 2.5 * rowP);
  }
  // printed line across the top edge, like the keypunch printed it
  const text = String(line).replace(/\t/g, '  ').slice(0, 80);
  g.fillStyle = ink; g.font = `600 ${fs}px "IBM Plex Mono", monospace`;
  for (let c = 0; c < text.length; c++) g.fillText(text[c].toUpperCase(), x0 + c * pitch, 0.1 * s);
  // holes: a dark punched rim first (so a hole still reads over another card), then the cut
  const hw = 0.055 * s, hh = 0.125 * s, rim = Math.max(1.5, 0.012 * s);
  const holes = [];
  for (let c = 0; c < text.length; c++) for (const p of punches(text[c])) holes.push([x0 + c * pitch - hw / 2, y12 + ROWS.indexOf(p) * rowP - hh / 2]);
  g.fillStyle = opts.rim || 'rgba(20,16,10,0.85)';
  for (const [x, y] of holes) g.fillRect(x - rim, y - rim, hw + 2 * rim, hh + 2 * rim);
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y] of holes) g.fillRect(x, y, hw, hh);
  g.restore();
  // stripe on the right edge, a colour band some decks had
  if (opts.band) { g.fillStyle = opts.band; g.globalCompositeOperation = 'source-atop'; g.fillRect(W - 0.12 * s, 0, 0.12 * s, H); g.globalCompositeOperation = 'source-over'; }
  return canvas;
}

export function cardCanvas(line, width = 1180, opts) {
  const c = document.createElement('canvas');
  c.width = width; c.height = Math.round(width * 3.25 / 7.375);
  return drawCard(c, line, opts);
}
