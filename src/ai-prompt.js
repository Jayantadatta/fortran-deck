// Shared by the browser (own key) and api/review.js (site key).
export const MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
export function buildPrompt({ question, code, output, verdict, lang }) {
  const cut = (s, n) => String(s || '').slice(0, n);
  return `You are a patient Fortran tutor for first-year university students (course AMTH 250).
Decide whether the student's program fully and correctly answers the question.
Look for: wrong formula or method, a method different from the one the question names, missing parts the question asks for,
answers typed in instead of computed, code that only works for the given data, and output that is wrong or incomplete.
Do NOT write the full corrected program. Point to line numbers and give short hints.
Reply in ${lang === 'bn' ? 'simple Banglish (Bangla in English letters)' : 'simple English'} as JSON only:
{"verdict":"correct" | "partly" | "wrong","problems":["..."],"hint":"one next step"}

QUESTION:
${cut(question, 4000)}

STUDENT CODE (with line numbers):
${cut(code, 8000).split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n')}

PROGRAM OUTPUT:
${cut(output, 3000)}

AUTOMATIC CHECK SAID: ${cut(verdict, 400)}`;
}
export async function callGemini(key, prompt) {
  let last = 'error';
  for (const m of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 800 } }),
    });
    if (r.ok) {
      const j = await r.json();
      const t = j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      try { return { ok: true, review: JSON.parse(t), model: m }; } catch { return { ok: true, review: { verdict: 'partly', problems: [t.slice(0, 1500)], hint: '' }, model: m }; }
    }
    last = r.status === 429 ? 'quota' : r.status === 400 || r.status === 403 ? 'badkey' : 'error';
    if (last === 'badkey') break;   // 404 = model retired: try the next one
  }
  return { ok: false, error: last };
}
