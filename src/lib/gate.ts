import type { Blocked, Point, Proposal } from './types';
import { locate, numbersIn } from './text';
import { vagueIn } from './vocab';

export type GateResult = { ok: true; point: Point } | { ok: false; blocked: Blocked };

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;

/**
 * The Proof Gate. Ordinary code, no AI.
 * 1. The quote must be found in the request, or the proposal is blocked.
 * 2. Every number in the claim must appear in the quote, or it is blocked.
 * 3. A quote that holds a vague word can only be Unclear, never Confirmed.
 */
export function gate(request: string, p: Proposal): GateResult {
  const at = locate(request, p.quote);
  if (!at) {
    return { ok: false, blocked: {
      id: nextId('b'), claim: p.label, quote: p.quote, source: p.source === 'ai' ? 'ai' : 'assumption',
      reason: 'The quoted words are not in the request.',
      question: `Do you need this: ${p.label.toLowerCase()}?`,
    } };
  }
  const exact = request.slice(at.start, at.end);
  const quoteNums = new Set(numbersIn(exact));
  const extra = numbersIn(p.label).filter(n => !quoteNums.has(n));
  if (extra.length) {
    return { ok: false, blocked: {
      id: nextId('b'), claim: p.label, quote: exact, source: p.source === 'ai' ? 'ai' : 'assumption',
      reason: `The claim adds ${extra.join(', ')}, which the quote does not say.`,
      question: `Can you confirm: ${p.label.toLowerCase()}?`,
    } };
  }
  const v = p.kind === 'vague' ? null : vagueIn(exact);
  return { ok: true, point: {
    ...p, id: nextId('p'), quote: exact, start: at.start, end: at.end,
    status: v || p.kind === 'vague' ? 'unclear' : 'confirmed',
    vague: v?.vague.key ?? (p.kind === 'vague' ? p.feature : undefined),
    vagueWord: v?.word ?? (p.kind === 'vague' ? exact : undefined),
  } };
}
