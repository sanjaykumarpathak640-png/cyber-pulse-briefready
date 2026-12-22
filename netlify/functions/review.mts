import type { Config, Context } from '@netlify/functions';

/**
 * Optional AI reading. Turns on only when GEMINI_API_KEY is set.
 * The AI only proposes points with quotes; the browser runs every one through the Proof Gate.
 */
const MAX = 5000;
const hits = new Map<string, number[]>();

export function mask(text: string): string {
  return text
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[email]')
    .replace(/(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g, '[phone]');
}

function limited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter(t => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 10;
}

const PROMPT = `You read a client's project request for a small website. List what the client actually states: deliverables, pages, features, dates, budget, who supplies content, and vague wording.
Rules: every point needs "quote", copied character for character from the request. Never add details the client did not write. Return JSON only.`;

export default async (req: Request, context: Context) => {
  const key = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') return Response.json({ enabled: Boolean(key) });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!key) return Response.json({ enabled: false, points: [] }, { status: 503 });
  if (limited(context.ip ?? 'x')) return Response.json({ error: 'Too many requests' }, { status: 429 });
  let text = '';
  try { text = String((await req.json())?.text ?? ''); } catch { return Response.json({ error: 'Bad JSON' }, { status: 400 }); }
  if (!text.trim() || text.length > MAX) return Response.json({ error: `Text must be 1 to ${MAX} characters` }, { status: 400 });

  const model = process.env.GEMINI_MODEL ?? 'gemini-2.0-flash';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      signal: ctl.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${PROMPT}\n\nRequest:\n${mask(text)}` }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: { type: 'OBJECT', properties: { points: { type: 'ARRAY', items: { type: 'OBJECT', properties: { claim: { type: 'STRING' }, quote: { type: 'STRING' } }, required: ['claim', 'quote'] } } }, required: ['points'] },
        },
      }),
    });
    if (!r.ok) return Response.json({ points: [] }, { status: 502 });
    const j = await r.json();
    const out = JSON.parse(j?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{"points":[]}');
    const points = Array.isArray(out?.points) ? out.points.slice(0, 30) : [];
    return Response.json({ points });
  } catch {
    return Response.json({ points: [] }, { status: 504 });
  } finally {
    clearTimeout(timer);
  }
};

export const config: Config = { path: '/api/review' };
