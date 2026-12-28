// Shared by the browser (own key) and api/review.js (site key).
export const MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
export function buildPrompt({ question, code, output, verdict, lang }) {
  const cut = (s, n) => String(s || '').slice(0, n);
  return `You check Fortran code for university students (course AMTH 250).
Your only job: compare the student's code with the question. Do NOT solve the question and do NOT write code.
The code already compiled. If its logic does what the question asks (the right method, every part asked for, values computed and not typed in),
the verdict is "correct", even if the spacing, labels, variable names, file names, loop style or output style differ from the sample.
Opening the data file under a different name, or printing to the screen instead of a file, is fine here: never count those as problems.
Say "partly" if some asked part is missing, and "wrong" if the method or a formula is wrong.
If not correct, say WHERE it is wrong in at most 2 very short lines, each starting with the line number, like "Line 16: uses false position, not bisection".
Nothing else: no hints, no explanations, no code.
Reply in ${lang === 'bn' ? 'simple Banglish (Bangla in English letters)' : 'simple English'} as JSON only:
{"verdict":"correct" | "partly" | "wrong","problems":["at most 2 short lines; empty if correct"]}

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
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 200 } }),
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
