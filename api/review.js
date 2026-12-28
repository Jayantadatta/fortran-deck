// Free AI review on Vercel: uses the site owner's free Gemini key (env GEMINI_API_KEY).
import { buildPrompt, callGemini } from '../src/ai-prompt.js';
const hits = new Map();   // light limit per visitor: 20 reviews per hour (per running instance)
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(200).json({ ok: false, error: 'nokey' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'x', now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= 20) return res.status(200).json({ ok: false, error: 'busy' });
  list.push(now); hits.set(ip, list);
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  try { res.status(200).json(await callGemini(key, buildPrompt(b))); }
  catch { res.status(200).json({ ok: false, error: 'error' }); }
}
