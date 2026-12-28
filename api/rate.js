// Star ratings for the site.
// GET  /api/rate              -> { avg, count }
// POST /api/rate {id, stars}  -> saves 1 to 5 stars for this browser (id is a random id kept in the
//                                browser; rating again replaces the old one, 0 removes it) and returns { avg, count }
import { redis } from './_redis.js';

const hits = new Map();   // at most 10 ratings an hour from one address (per running instance)

async function summary() {
  const v = await redis([['HVALS', 'rate:stars']]);
  if (!v) return { ok: false, error: 'nostore' };
  const s = (v[0] || []).map(Number).filter(x => x >= 1 && x <= 5);
  return { ok: true, count: s.length, avg: s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length * 10) / 10 : 0 };
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'GET') return res.status(200).json(await summary());
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const stars = Math.round(+b.stars), id = String(b.id || '');
  if (!(stars >= 0 && stars <= 5) || !/^[a-z0-9]{12,40}$/i.test(id)) return res.status(200).json({ ok: false, error: 'bad' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'x', now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= 10) return res.status(200).json({ ok: false, error: 'busy' });
  list.push(now); hits.set(ip, list);
  await redis([stars ? ['HSET', 'rate:stars', id, String(stars)] : ['HDEL', 'rate:stars', id]]);
  res.status(200).json(await summary());
}
