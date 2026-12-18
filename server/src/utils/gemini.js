// One call to Google Gemini (vision) that returns JSON, used by every passport reader.
// When a model is busy (Google's "high demand") it waits and tries again; when it is still busy,
// or out of its daily limit, the next model is tried. Total time stays under the browser's 120 s.

// Lite first: answers in 2-4 seconds on the free tier (the bigger ones wait 20-110 s in the free queue)
const MODELS = () => [
  ...new Set(
    [process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', ...(process.env.GEMINI_FALLBACK_MODELS || 'gemini-flash-lite-latest,gemini-3.1-flash-lite,gemini-flash-latest').split(',')]
      .map((m) => m.trim())
      .filter(Boolean),
  ),
];
const BUSY = new Set([500, 502, 503, 504]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const geminiKeySet = () => Boolean(process.env.GEMINI_API_KEY);

/** For a second look when the first reading is not sure: each of these reads the page at the same time
 *  (a stronger model, and a different fast one). Pro models need a paid Google key: then set
 *  GEMINI_STRONG_MODELS=gemini-pro-latest,gemini-3.1-flash-lite */
export const STRONG_MODELS = () =>
  (process.env.GEMINI_STRONG_MODELS || 'gemini-3.5-flash,gemini-3.1-flash-lite').split(',').map((m) => m.trim()).filter(Boolean);

/**
 * prompt: text, images: [{ mimeType, data: <base64> }], fields: field names (all strings)
 * -> the parsed JSON answer   (throws on error: err.status 429 = limit reached on every model)
 */
export async function askGeminiJson(prompt, images, fields, tag = 'gemini', { models = MODELS(), budgetMs = 100_000, tryMs = 45_000 } = {}) {
  const schema = { type: 'OBJECT', properties: Object.fromEntries(fields.map((k) => [k, { type: 'STRING' }])) };
  const payload = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }, ...images.map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.data } }))] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema },
  });
  const until = Date.now() + budgetMs;
  let last;
  for (const model of models) {
    // A busy model gets 2 more tries after a short wait; a limit or unknown model goes straight to the next
    for (let attempt = 0; attempt < 3 && Date.now() < until; attempt++) {
      if (attempt) await wait(attempt * 2000);
      try {
        const answer = await ask(model, payload, Math.min(tryMs, until - Date.now()));
        Object.defineProperty(answer, 'model', { value: model }); // which model answered (not part of the JSON)
        return answer;
      } catch (e) {
        last = e;
        console.warn(`[${tag}]`, model, e.status || e.name || '', String(e.message).slice(0, 120));
        if (!BUSY.has(e.status) && e.name !== 'TimeoutError') break;
      }
    }
  }
  throw last || new Error('AI error');
}

async function ask(model, payload, ms) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: payload,
    signal: AbortSignal.timeout(Math.max(5_000, ms)),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error?.message || `Gemini error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error('Gemini did not return the passport details');
    err.status = 502;
    throw err;
  }
}
