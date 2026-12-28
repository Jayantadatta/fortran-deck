// Free AI review on Vercel: uses the site owner's free Gemini key (env GEMINI_API_KEY).
// GET  /api/review  -> how many shared reviews are used today, the daily limit and when it resets
// POST /api/review  -> one review
// The day counter lives in a free Redis store added from Vercel > Storage (REDIS_URL, or the
// Upstash REST pair *_REST_API_URL / *_REST_API_TOKEN). Without it reviews still work; only the count is unknown.
// Google does not report what is left, so the site counts its own reviews. The limit is
// AI_DAILY_LIMIT if set, else the count at which Google last said "quota used up".
import { buildPrompt, callGemini } from '../src/ai-prompt.js';

const hits = new Map();   // light limit per visitor: 20 reviews per hour (per running instance)
// Vercel names the variables after the prefix chosen when the store is connected (KV_, STORAGE_, ...)
const urlName = Object.keys(process.env).find(k => /REST_API_URL$|REDIS_REST_URL$/.test(k));
const R_URL = urlName && process.env[urlName];
const R_TOK = urlName && process.env[urlName.replace(/URL$/, 'TOKEN')];

let tcp = null;   // a client for a plain REDIS_URL, kept between calls on a warm instance
async function redis(cmds) {
  try {
    if (R_URL && R_TOK) {
      const r = await fetch(R_URL.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + R_TOK, 'content-type': 'application/json' }, body: JSON.stringify(cmds) });
      return r.ok ? (await r.json()).map(x => x.result) : null;
    }
    if (!process.env.REDIS_URL) return null;
    if (!tcp) {
      const { createClient } = await import('redis');
      tcp = createClient({ url: process.env.REDIS_URL, socket: { connectTimeout: 4000, reconnectStrategy: false } });
      tcp.on('error', () => {});
      await tcp.connect();
    }
    return await Promise.all(cmds.map(c => tcp.sendCommand(c.map(String))));
  } catch { tcp = null; return null; }
}

// Gemini's free quota resets at midnight Pacific time
export function day(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
  const key = `${p.year}-${p.month}-${p.day}`;
  let reset = Date.UTC(+p.year, +p.month - 1, +p.day + 1, 8);   // midnight PST
  const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: '2-digit', hourCycle: 'h23' }).format(new Date(reset));
  if (h === 1) reset -= 3600e3;                                     // daylight time: midnight is an hour earlier
  return { key, reset };
}

async function usage() {
  const d = day(), out = await redis([['GET', 'ai:n:' + d.key], ['GET', 'ai:full:' + d.key], ['GET', 'ai:limit']]);
  // the limit: AI_DAILY_LIMIT, else the count when Google last said "used up", else 500
  // (the smaller published free figure for Flash-Lite). Models we fall back to add more,
  // so if the count passes the estimate while reviews still work, the estimate grows.
  const used = out ? +(out[0] || 0) : null, full = !!(out && out[1]);
  let limit = +process.env.AI_DAILY_LIMIT || (out && +out[2]) || 500;
  if (used != null && !full && used >= limit) limit = used + Math.ceil(limit * 0.1);
  return { ok: true, counted: !!out, used, limit, full, resetAt: new Date(d.reset).toISOString() };
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'GET') return res.status(200).json(await usage());
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(200).json({ ok: false, error: 'nokey' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'x', now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= 20) return res.status(200).json({ ok: false, error: 'busy' });
  list.push(now); hits.set(ip, list);
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const d = day(), ttl = 2 * 86400;
  let out;
  try { out = await callGemini(key, buildPrompt(b)); } catch { out = { ok: false, error: 'error' }; }
  if (out.ok) await redis([['INCR', 'ai:n:' + d.key], ['EXPIRE', 'ai:n:' + d.key, ttl]]);
  else if (out.error === 'quota') {
    const n = await redis([['GET', 'ai:n:' + d.key]]);
    await redis([['SET', 'ai:full:' + d.key, '1', 'EX', ttl], ...(n && +n[0] > 0 ? [['SET', 'ai:limit', String(+n[0])]] : [])]);
  }
  res.status(200).json(out);
}
