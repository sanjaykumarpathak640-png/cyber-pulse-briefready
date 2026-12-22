import type { Proposal } from './types';

/** Optional AI reading through our own server route. Returns [] when AI is off, slow or failing. */
export async function aiStatus(): Promise<boolean> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch('/api/review', { signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return false;
    const j = await r.json();
    return j?.enabled === true;
  } catch { return false; }
}

export async function aiProposals(text: string): Promise<Proposal[]> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 16000);
    const r = await fetch('/api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return [];
    const j = await r.json();
    if (!Array.isArray(j?.points)) return [];
    return j.points
      .filter((p: any) => typeof p?.claim === 'string' && typeof p?.quote === 'string')
      .slice(0, 30)
      .map((p: any) => ({ kind: 'feature', label: String(p.claim).slice(0, 140), quote: String(p.quote).slice(0, 300), source: 'ai' as const }));
  } catch { return []; }
}

/**
 * A made-up AI answer for the current request with four planted mistakes,
 * so anyone can watch the Proof Gate work without an AI key.
 */
export function gateTestProposals(request: string, realQuote?: string): Proposal[] {
  const out: Proposal[] = [];
  if (realQuote) out.push({ kind: 'feature', label: `AI: ${realQuote}`, quote: realQuote, source: 'ai' });
  out.push({ kind: 'feature', label: 'AI: Online payments with Razorpay', quote: 'with online payments through Razorpay', source: 'ai' });
  if (realQuote) out.push({ kind: 'deadline', label: `AI: ${realQuote}, ready by 15 March`, quote: realQuote, source: 'ai' });
  out.push({ kind: 'feature', label: 'AI: A blog with weekly posts', quote: 'and a blog with weekly posts', source: 'ai' });
  void request;
  return out;
}
