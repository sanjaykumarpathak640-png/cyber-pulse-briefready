export interface Span { start: number; end: number; text: string }

/** Every match of a pattern, with its position in the text. */
export function findAll(text: string, re: RegExp): Span[] {
  const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
  const g = new RegExp(re.source, flags);
  const out: Span[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text))) {
    if (m[0].length === 0) { g.lastIndex++; continue; }
    out.push(trim({ start: m.index, end: m.index + m[0].length, text: m[0] }));
  }
  return out;
}

/** Drops spaces and trailing punctuation from the ends of a span. */
export function trim(s: Span): Span {
  let { start, end } = s;
  const t = s.text;
  let a = 0, b = t.length;
  while (a < b && /\s/.test(t[a])) a++;
  while (b > a && /[\s,;:.!?]/.test(t[b - 1])) b--;
  return { start: start + a, end: start + b, text: t.slice(a, b) };
}

export function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

export function inside(inner: { start: number; end: number }, outer: { start: number; end: number }): boolean {
  return inner.start >= outer.start && inner.end <= outer.end;
}

/** The sentence or line that holds a position. */
export function sentenceAt(text: string, i: number): Span {
  let start = i, end = i;
  while (start > 0 && !/[.!?\n]/.test(text[start - 1])) start--;
  while (end < text.length && !/[.!?\n]/.test(text[end])) end++;
  return { start, end, text: text.slice(start, end) };
}

export function sentences(text: string): Span[] {
  return findAll(text, /[^.!?\n]+/);
}

function normChar(c: string): string {
  if (/[‘’`´]/.test(c)) return "'";
  if (/[“”]/.test(c)) return '"';
  return c.toLowerCase();
}

/**
 * Finds a quote in the request, ignoring case, curly quotes and runs of spaces.
 * Returns its exact position in the original text, or null if it is not there.
 */
export function locate(request: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim();
  if (!q) return null;
  const map: number[] = [];
  let norm = '';
  let lastSpace = false;
  for (let i = 0; i < request.length; i++) {
    const c = request[i];
    if (/\s/.test(c)) {
      if (lastSpace) continue;
      norm += ' '; map.push(i); lastSpace = true;
    } else {
      norm += normChar(c); map.push(i); lastSpace = false;
    }
  }
  let nq = '';
  let sp = false;
  for (const c of q) {
    if (/\s/.test(c)) { if (!sp) nq += ' '; sp = true; }
    else { nq += normChar(c); sp = false; }
  }
  const at = norm.indexOf(nq);
  if (at < 0) return null;
  return { start: map[at], end: map[at + nq.length - 1] + 1 };
}

/** Digits in a piece of text, used to stop a claim from adding numbers. */
export function numbersIn(s: string): string[] {
  return (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map(n => n.replace(/,/g, ''));
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
