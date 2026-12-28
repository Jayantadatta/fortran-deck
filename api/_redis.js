// Redis for the counters (files starting with _ are not routes on Vercel).
// Works with a plain REDIS_URL or the Upstash REST pair *_REST_API_URL / *_REST_API_TOKEN.
const urlName = Object.keys(process.env).find(k => /REST_API_URL$|REDIS_REST_URL$/.test(k));
const R_URL = urlName && process.env[urlName];
const R_TOK = urlName && process.env[urlName.replace(/URL$/, 'TOKEN')];
let tcp = null;   // a client for a plain REDIS_URL, kept between calls on a warm instance
export async function redis(cmds) {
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
