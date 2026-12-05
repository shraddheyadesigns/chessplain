// Chessplain's AI helper on Vercel. Vercel turns every file in /api into a server function,
// so this one answers at /api/ai, the same address the page already calls.
// The logic lives in the Netlify function; this file only adapts it to Vercel.
// The API key stays on the server (Vercel env var GEMINI_API_KEY), never in the page.
import handler from '../netlify/functions/ai.mjs';

const ip = req => (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'anon';

export const GET = req => handler(req, { ip: ip(req) });
export const POST = req => handler(req, { ip: ip(req) });
