import type { Analysis, DecisionKey } from './types';

export const TBC = 'To be confirmed';

export interface Field { key: string; label: string; value: string; quote?: string; status: 'confirmed' | 'tbc' | 'edited' | 'answered'; version?: number }
export type Answers = Record<string, { value: string; quote: string; v: number }>;
export interface CheckItem { id: string; text: string; done: boolean; added: boolean }

const FIELD_ORDER: (DecisionKey | 'project')[] = ['project', 'pagelist', 'features', 'concepts', 'count', 'platforms', 'formats', 'length', 'footage', 'platform', 'accounts', 'admin', 'text', 'photos', 'usage', 'colours', 'music', 'deadline', 'style', 'budget', 'domain', 'contact', 'payment', 'store', 'rights', 'approver', 'done'];

/** Brief fields, filled only from confirmed decisions. Anything else reads "To be confirmed". */
export function briefFields(a: Analysis, overrides: Record<string, string>, answers: Answers = {}): Field[] {
  const project = a.points.find(p => p.kind === 'project' && p.status === 'confirmed');
  const out: Field[] = [];
  for (const key of FIELD_ORDER) {
    let label: string, value: string, quote: string | undefined;
    if (key === 'project') {
      label = 'Project';
      value = project ? project.label : TBC;
      quote = project?.quote;
    } else {
      const d = a.decisions.find(x => x.key === key);
      if (!d) continue;
      label = d.label;
      const confirmed = d.status === 'confirmed';
      value = confirmed ? d.detail : TBC;
      quote = confirmed ? d.pointIds.map(id => a.points.find(p => p.id === id)?.quote).filter(Boolean).join('” · “') : undefined;
    }
    const o = overrides[key];
    const ans = answers[key];
    if (o !== undefined && o.trim() !== '' && o !== value && o !== ans?.value) out.push({ key, label, value: o, status: 'edited' });
    else if (ans) out.push({ key, label, value: ans.value, quote: ans.quote, status: 'answered', version: ans.v });
    else out.push({ key, label, value, quote, status: value === TBC ? 'tbc' : 'confirmed' });
  }
  return out;
}

export function checklist(a: Analysis, ticks: Record<string, boolean>, extra: { id: string; text: string; done: boolean }[]): CheckItem[] {
  return [
    ...a.deliverables.map(d => ({ id: `${d.label}`, text: d.waiting.length ? `${d.label} (waiting on ${d.waiting.length} answer${d.waiting.length > 1 ? 's' : ''})` : d.label, done: !!ticks[d.label], added: false })),
    ...extra.map(e => ({ id: e.id, text: e.text, done: e.done, added: true })),
  ];
}

export function briefText(a: Analysis, fields: Field[], items: CheckItem[], md: boolean): string {
  const h = (s: string) => (md ? `## ${s}` : s.toUpperCase());
  const lines: string[] = [];
  lines.push(md ? '# Project brief (draft)' : 'PROJECT BRIEF (DRAFT)', '');
  lines.push(h('Agreed and open points'));
  for (const f of fields) {
    const tag = f.status === 'edited' ? ' [edited by us, not yet confirmed by the client]' : f.status === 'answered' ? ` [client answered, v${f.version}]` : '';
    lines.push(md ? `- **${f.label}:** ${f.value}${tag}` : `${f.label}: ${f.value}${tag}`);
    if (f.quote && (f.status === 'confirmed' || f.status === 'answered')) lines.push(md ? `  - Client wrote: “${f.quote}”` : `   Client wrote: “${f.quote}”`);
  }
  lines.push('', h('Deliverables checklist'));
  for (const i of items) lines.push(`${md ? '- ' : ''}[${i.done ? 'x' : ' '}] ${i.text}${i.added ? ' (added by us)' : ''}`);
  lines.push('', h('Original request'), md ? a.request.split('\n').map(l => `> ${l}`).join('\n') : `“${a.request}”`);
  return lines.join('\n');
}

export function questionMessage(texts: string[]): string {
  if (!texts.length) return '';
  return [
    'Hi! Thanks for the details. A few quick questions before we start:',
    '',
    ...texts.map((t, i) => `${i + 1}. ${t}`),
    '',
    'You can reply with the numbers, for example “1: 10 January”.',
  ].join('\n');
}
