/** Reads the plain text of an .eml file (or returns a .txt as it is). */
export interface Imported { text: string; subject?: string; from?: string; name: string }

function decodeQP(s: string): string {
  const bytes: number[] = [];
  const t = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9A-F]{2}$/i.test(t.slice(i + 1, i + 3))) { bytes.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...new TextEncoder().encode(t[i]));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function decodeB64(s: string): string {
  try { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s+/g, '')), c => c.charCodeAt(0))); } catch { return s; }
}

function header(head: string, name: string): string | undefined {
  const m = head.match(new RegExp(`^${name}:\\s*((?:.*)(?:\\r?\\n[ \\t].*)*)`, 'im'));
  return m ? m[1].replace(/\r?\n[ \t]+/g, ' ').trim() : undefined;
}

function decodeWord(s?: string): string | undefined {
  return s?.replace(/=\?[^?]+\?([BQ])\?([^?]*)\?=/gi, (_, enc, txt) => enc.toUpperCase() === 'B' ? decodeB64(txt) : decodeQP(txt.replace(/_/g, ' ')));
}

function partBody(part: string): { type: string; body: string } {
  const i = part.search(/\r?\n\r?\n/);
  const head = i < 0 ? '' : part.slice(0, i);
  let body = i < 0 ? part : part.slice(i).replace(/^\r?\n\r?\n/, '');
  const type = (header(head, 'Content-Type') ?? 'text/plain').toLowerCase();
  const enc = (header(head, 'Content-Transfer-Encoding') ?? '').toLowerCase();
  if (enc.includes('quoted-printable')) body = decodeQP(body);
  else if (enc.includes('base64')) body = decodeB64(body);
  return { type, body };
}

function stripHtml(h: string): string {
  return h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
}

export function readEmail(raw: string, name: string): Imported {
  if (!/^(?:from|subject|to|date|mime-version|received|return-path):/im.test(raw.slice(0, 2000))) return { text: raw.trim(), name };
  const i = raw.search(/\r?\n\r?\n/);
  const head = raw.slice(0, i);
  const subject = decodeWord(header(head, 'Subject'));
  const from = decodeWord(header(head, 'From'));
  const ctype = header(head, 'Content-Type') ?? '';
  let text = '';
  const b = ctype.match(/boundary="?([^";]+)"?/i);
  if (b) {
    const parts = raw.split(`--${b[1]}`).slice(1).map(partBody);
    const nested = parts.find(p => /multipart\//.test(p.type));
    const plain = parts.find(p => p.type.startsWith('text/plain'));
    const html = parts.find(p => p.type.startsWith('text/html'));
    if (plain) text = plain.body;
    else if (nested) return readEmail(`Content-Type: ${nested.type}\n\n${nested.body}`.replace(/^/, ''), name);
    else if (html) text = stripHtml(html.body);
  } else {
    const p = partBody(raw);
    text = p.type.startsWith('text/html') ? stripHtml(p.body) : p.body;
  }
  // drop quoted earlier messages and signatures
  text = text.split(/\r?\n(?:On .+wrote:|-- ?\r?\n|>)/)[0];
  return { text: text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim(), subject, from, name };
}

export function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}
