// One call to Google Gemini (vision) that returns JSON, used by every passport reader.
// When a model is busy (Google's "high demand") it waits and tries again; when it is still busy,
// or out of its daily limit, the next model is tried. Total time stays under the browser's 120 s.

// Lite first: answers in 1-2 seconds on the free tier
const MODELS = () => [
  ...new Set(
    [process.env.GEMINI_MODEL || 'gemini-flash-lite-latest', ...(process.env.GEMINI_FALLBACK_MODELS || 'gemini-flash-latest,gemini-2.5-flash').split(',')]
      .map((m) => m.trim())
      .filter(Boolean),
  ),
];
const BUSY = new Set([500, 502, 503, 504]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const geminiKeySet = () => Boolean(process.env.GEMINI_API_KEY);

/**
 * prompt: text, images: [{ mimeType, data: <base64> }], fields: field names (all strings)
 * -> the parsed JSON answer   (throws on error: err.status 429 = limit reached on every model)
 */
export async function askGeminiJson(prompt, images, fields, tag = 'gemini') {
  const schema = { type: 'OBJECT', properties: Object.fromEntries(fields.map((k) => [k, { type: 'STRING' }])) };
  const payload = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }, ...images.map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.data } }))] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema },
  });
  const until = Date.now() + 100_000;
  let last;
  for (const model of MODELS()) {
    // A busy model gets 2 more tries after a short wait; a limit or unknown model goes straight to the next
    for (let attempt = 0; attempt < 3 && Date.now() < until; attempt++) {
      if (attempt) await wait(attempt * 2000);
      try {
        return await ask(model, payload, Math.min(45_000, until - Date.now()));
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
