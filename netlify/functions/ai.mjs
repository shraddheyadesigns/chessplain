// Chessplain's AI helper on Netlify: a thin bridge to Google's Gemini API.
// The API key stays here on the server (environment variable GEMINI_API_KEY), never in the page.
// GET  /api/ai            -> { ok: true } when a key is set (the page uses this to switch the AI features on)
// POST /api/ai {prompt, images?, json?} -> { text } or { json }

const MAX_PROMPT = 24000;          // characters
const MAX_IMAGE = 7_000_000;       // base64 characters (~5 MB)
const PER_MINUTE = 12;             // requests per visitor per minute (best effort; resets when the function cold-starts)
const seen = new Map();

function limited(ip) {
  const now = Date.now(), list = (seen.get(ip) || []).filter(t => now - t < 60_000);
  list.push(now); seen.set(ip, list);
  if (seen.size > 5000) seen.clear();
  return list.length > PER_MINUTE;
}

export default async (req, context) => {
  const key = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') return Response.json({ ok: !!key });
  if (req.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 });
  if (!key) return Response.json({ error: 'The site has no GEMINI_API_KEY set.' }, { status: 503 });
  if (limited(context?.ip || req.headers.get('x-nf-client-connection-ip') || 'anon')) return Response.json({ error: 'Slow down a little.' }, { status: 429 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: 'bad json' }, { status: 400 }); }
  const { prompt, images = [], json = false } = body || {};
  if (typeof prompt !== 'string' || !prompt || prompt.length > MAX_PROMPT || !Array.isArray(images) || images.length > 1)
    return Response.json({ error: 'bad request' }, { status: 400 });

  const parts = [{ text: prompt }];
  for (const d of images) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(d));
    if (!m || m[2].length > MAX_IMAGE) return Response.json({ error: 'image' }, { status: 400 });
    parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
  }

  // Gemini sometimes answers "high demand" (503) or runs out of a model's quota (429). Try the main model
  // twice, then a lighter fallback model, before giving up. Quotas are per model, so the fallback often works.
  const main = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const tries = [main, main, ...(process.env.GEMINI_FALLBACK || 'gemini-flash-lite-latest').split(',').map(s => s.trim()).filter(m => m && m !== main)];
  const payload = JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: json ? { responseMimeType: 'application/json' } : {} });
  const busy = s => s === 429 || s === 500 || s === 503 || s === 504;
  // Gemini can also just hang when it's swamped: give each try a time limit, and the whole thing 45 s.
  const PER_TRY = [16000, 12000, 15000], end = Date.now() + 45000;
  let r = null, j = null, first = null, used = '';
  for (let i = 0; i < tries.length; i++) {
    if (i) await new Promise(res => setTimeout(res, i === 1 ? 700 : 300));
    const left = end - Date.now(); if (left < 3000) break;
    used = tries[i];
    try {
      r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(tries[i])}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: payload,
        signal: AbortSignal.timeout(Math.min(PER_TRY[Math.min(i, 2)], left)),
      });
      j = await r.json().catch(() => null);
    } catch { r = null; j = null; }
    if (r && r.ok) break;
    first = first || { status: r ? r.status : 0, msg: (j && j.error && j.error.message) || (r ? 'upstream' : 'Gemini took too long to answer.') };
    if (r && !busy(r.status)) break;          // a real error (bad request, bad key): retrying won't help
    if (!r && i === 0) i++;                   // it hung: don't wait on the same model again, go to the fallback
  }
  if (!r || !r.ok) {
    const s = first ? first.status : 0; first = first || { msg: 'Gemini took too long to answer.' };   // report the main model's error, not the fallback's
    return Response.json({ error: first.msg, busy: busy(s) || !s }, { status: s === 429 ? 429 : busy(s) || !s ? 503 : 502 });
  }

  const text = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(p => p.text || '').join('');
  if (json) {
    let parsed = null;
    try { parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch {}
    return Response.json({ json: parsed }, { headers: { 'x-ai-model': used } });
  }
  return Response.json({ text }, { headers: { 'x-ai-model': used } });
};

export const config = { path: '/api/ai' };
