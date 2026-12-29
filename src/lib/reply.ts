import type { Analysis, Question } from './types';
import { vagueByKey } from './vocab';

export interface ReplyMatch {
  n: number;
  question: Question;
  raw: string;
  value: string;
  clash?: string;
}

const LINE = /^\s*(?:q(?:uestion)?\s*)?(\d{1,2})\s*(?:[:.)\-–]|ka (?:answer|jawab)\s*[:\-]?|answer\s*[:\-]?)\s*(.+)$/i;

/**
 * Reads a client's reply such as "1: 10 Jan, 2: b". Each numbered answer is
 * matched to the question with that number in the message that was sent.
 */
export function parseReply(reply: string, asked: Question[], a: Analysis): { matches: ReplyMatch[]; unmatched: string[] } {
  const parts = reply
    .split(/\n|,\s*(?=(?:q\s*)?\d{1,2}\s*[:.)\-–])/i)
    .map(s => s.trim())
    .filter(Boolean);
  const matches: ReplyMatch[] = [];
  const unmatched: string[] = [];
  for (const part of parts) {
    const m = part.match(LINE);
    const n = m ? parseInt(m[1], 10) : NaN;
    const q = asked[n - 1];
    if (!m || !q) { unmatched.push(part); continue; }
    let value = m[2].trim();
    const v = q.vague ? vagueByKey(q.vague) : undefined;
    const ab = value.match(/^\(?([ab])\)?(?:\s|$|[.,!])/i);
    if (v && ab) value = v.readings[ab[1].toLowerCase() === 'a' ? 0 : 1].title;
    const d = q.decision ? a.decisions.find(x => x.key === q.decision) : undefined;
    const clash = d && d.status === 'confirmed' ? `The request already said “${d.detail}”.` : undefined;
    matches.push({ n, question: q, raw: m[2].trim(), value, clash });
  }
  return { matches, unmatched };
}
