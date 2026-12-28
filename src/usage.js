// Shared AI review allowance: the gauge in the header and the line in the Limits section.
let cache = null, at = 0;
export async function getUsage() {
  if (cache && Date.now() - at < 60e3) return cache;
  try { const r = await fetch('/api/review', { cache: 'no-store' }); if (!r.ok) throw 0; cache = await r.json(); at = Date.now(); } catch { cache = null; }
  return cache;
}
export const forgetUsage = () => { at = 0; };

// share left, 0 to 1, or null when unknown
export function left(u) {
  if (!u) return null;
  if (u.full) return 0;
  if (u.counted && u.limit) return Math.max(0, 1 - u.used / u.limit);
  return null;
}

const until = iso => {
  const m = Math.max(0, Math.round((new Date(iso) - Date.now()) / 60e3)), h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
};
const clock = iso => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function usageText(u) {
  if (!u) return 'Could not read today\u2019s AI allowance.';
  const reset = `Resets in ${until(u.resetAt)}, at ${clock(u.resetAt)} your time.`;
  if (u.full) return `Used up for today. ${reset}`;
  if (u.counted && u.limit) return `About ${Math.max(0, u.limit - u.used)} of ${u.limit} reviews left today. ${reset}`;
  if (u.counted) return `${u.used} reviews used today. ${reset}`;
  return reset;
}

// a half-circle meter: the coloured arc is what is left, the needle points at it
export function gaugeSvg(u, size = 20) {
  const f = left(u), a = Math.PI * (1 - (f == null ? 0.5 : f));
  const x = 12 + 7 * Math.cos(a), y = 15 - 7 * Math.sin(a);
  const col = f == null ? 'currentColor' : f > 0.4 ? 'var(--good)' : f > 0.15 ? 'var(--warn)' : 'var(--bad)';
  const arc = f ? `<path d="M3 15 A9 9 0 0 1 ${(12 - 9 * Math.cos(Math.PI * f)).toFixed(2)} ${(15 - 9 * Math.sin(Math.PI * f)).toFixed(2)}" stroke="${col}" stroke-width="2.25" fill="none" stroke-linecap="round"/>` : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
    <path d="M3 15 A9 9 0 0 1 21 15" opacity=".35"/>${arc}
    <line x1="12" y1="15" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" class="needle"/><circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none"/></svg>`;
}
