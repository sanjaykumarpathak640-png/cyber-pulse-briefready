import type { Analysis, Blocked, Decision, DecisionKey, Deliverable, Point, Proposal, Question } from './types';
import { extract } from './extract';
import { gate } from './gate';
import { vagueByKey } from './vocab';
import { detectType, packOf, type ProjectType } from './packs';
import { findAll } from './text';

/**
 * Details a generic brief or AI draft tends to add on its own.
 * Each one goes to the Proof Gate with no words from the request behind it,
 * so it lands in the Blocked tray unless the client actually said it.
 */
export const ASSUMPTIONS: { claim: string; evidence: RegExp; question: string }[] = [
  { claim: 'Online payments included', evidence: /pay|payment|fees? online|upi|razorpay|checkout|cart/i, question: 'Should visitors be able to pay online on the site?' },
  { claim: 'Contact form on the site', evidence: /\bform\b|enquiry|inquiry|contact/i, question: 'Do you want a contact form, or is WhatsApp or a phone number enough?' },
  { claim: 'Builder writes the page text', evidence: /\btext\b|content|copy(?:writing)?|write/i, question: 'Should we write the page text, or will you send it?' },
  { claim: 'Logo design included', evidence: /\blogo\b/i, question: 'Do you already have a logo, or do you need one designed?' },
  { claim: 'Builder buys the domain and hosting', evidence: /domain|hosting|\.(?:com|in)\b/i, question: 'Do you already own a domain name and hosting?' },
  { claim: 'Staff can edit the site themselves', evidence: /admin|update|edit|khud|ourselves|manage/i, question: 'Will your staff need to update the site themselves after launch?' },
  { claim: 'Basic SEO setup included', evidence: /\bseo\b|google search|rank/i, question: 'Do you want the site set up to show up in Google search?' },
  { claim: 'Two rounds of design changes', evidence: /revision|changes|round/i, question: 'How many rounds of changes do you expect?' },
];

const DECISION_LABEL: Record<string, string> = {
  deadline: 'Launch date', pagelist: 'Page list', features: 'What the site must do', text: 'Page text',
  photos: 'Photos and logo', contact: 'Where enquiries go', payment: 'Payment account', style: 'Visual style',
  budget: 'Budget', domain: 'Domain and hosting', approver: 'Who approves', done: 'What counts as finished',
};

const PRIORITY: DecisionKey[] = ['deadline', 'pagelist', 'features', 'count', 'platforms', 'concepts', 'footage', 'text', 'photos', 'contact', 'payment', 'formats', 'length', 'platform', 'accounts', 'style', 'budget', 'usage', 'colours', 'music', 'admin', 'store', 'rights', 'domain', 'approver', 'done'];

const NEEDS: Record<string, DecisionKey[]> = {
  // website deliverables
  page: ['deadline', 'text', 'style'],
  pages: ['deadline', 'pagelist', 'text', 'style'],
  website: ['deadline', 'pagelist', 'features', 'text', 'style'],
  gallery: ['deadline', 'photos'],
  whatsapp: ['deadline', 'contact'],
  form: ['deadline', 'contact'],
  booking: ['deadline', 'contact'],
  payments: ['deadline', 'payment'],
  shop: ['deadline', 'payment', 'photos'],
  login: ['deadline'],
  blog: ['text'],
  map: [],
  reviews: ['text'],
  prices: ['text'],
  language: ['text'],
};

function readingQuestion(word: string, key: string): string {
  const v = vagueByKey(key);
  if (!v) return `You said “${word}”. What exactly do you mean?`;
  return `You said “${word}”. Did you mean (a) ${v.readings[0].title.toLowerCase()}, or (b) ${v.readings[1].title.toLowerCase()}?`;
}

function decide(points: Point[]): Decision[] {
  const of = (...kinds: Point['kind'][]) => points.filter(p => kinds.includes(p.kind));
  const vagueOf = (area: string) => points.find(p => p.vague && vagueByKey(p.vague)?.area === area);
  const features = of('feature');
  const fkeys = new Set(features.map(f => f.feature));
  const out: Decision[] = [];
  const push = (key: DecisionKey, status: Decision['status'], detail: string, pts: Point[], question: string, vp?: Point) =>
    out.push({ key, label: DECISION_LABEL[key], status, detail, pointIds: pts.map(p => p.id), question, vague: vp?.vague, vagueWord: vp?.vagueWord });

  // Launch date
  const dl = of('deadline').filter(p => p.status === 'confirmed');
  const vt = vagueOf('deadline');
  if (dl.length) push('deadline', 'confirmed', dl[0].label, dl, '');
  else if (vt) push('deadline', 'unclear', `“${vt.vagueWord}” gives no date`, [vt], `You said “${vt.vagueWord}”. Which date must the site be live?`, vt);
  else push('deadline', 'missing', 'No date given', [], 'By which date must the site be live?');

  // Page list
  const names = of('pages');
  const count = of('pagecount')[0];
  const vp = vagueOf('pages');
  if (names.length) {
    const list = names.flatMap(n => (n.feature ?? '').split('|')).filter(Boolean);
    const n = count ? Number(count.feature) : 0;
    if (n && n !== list.length) push('pagelist', 'unclear', `${n} pages asked, ${list.length} named`, [...names, count], `You asked for ${n} pages and named ${list.join(', ')}. Which ${n - list.length > 0 ? 'other pages' : 'pages'} should there be?`);
    else push('pagelist', 'confirmed', list.join(', '), names, '');
  } else if (vp) push('pagelist', 'unclear', `“${vp.vagueWord}” gives no list`, [vp], `You said “${vp.vagueWord}”. Which pages exactly?`, vp);
  else if (count) push('pagelist', 'missing', `${count.feature} pages, not named`, [count], `Which ${count.feature} pages do you want? For example Home, About, Gallery, Contact.`);
  else push('pagelist', 'missing', 'No pages named', [], 'Which pages should the site have?');

  // Features
  const etc = points.find(p => p.vague === 'etc');
  if (features.length && etc) push('features', 'unclear', `Listed, but ends with “${etc.vagueWord}”`, [...features, etc], `Your list ends with “${etc.vagueWord}”. Are these all the features, or will more follow?`, etc);
  else if (features.length) push('features', 'confirmed', features.map(f => f.label).join(', '), features, '');
  else push('features', 'missing', 'No features named', [], 'What must the site do for visitors: for example an enquiry form, gallery, WhatsApp button or online payments?');

  // Text and photos
  const owners = of('text', 'photos');
  const textOwner = owners.filter(p => p.kind === 'text');
  const photoOwner = owners.filter(p => p.kind === 'photos' || p.feature === 'both');
  if (textOwner.length) push('text', 'confirmed', textOwner[0].label, textOwner, '');
  else push('text', 'missing', 'Not said', [], 'Who will write the text for each page: you, or us?');
  if (photoOwner.length) push('photos', 'confirmed', photoOwner[0].label, photoOwner, '');
  else push('photos', 'missing', 'Not said', [], 'Who will provide the photos and logo, and by when?');

  // Contact and payments, only when a feature needs them
  if (['whatsapp', 'form', 'booking'].some(k => fkeys.has(k))) {
    const c = of('contact');
    if (c.length) push('contact', 'confirmed', c[0].label, c, '');
    else push('contact', 'missing', 'No number or email given', [], fkeys.has('whatsapp') ? 'Which WhatsApp number should enquiries go to?' : 'Which phone number or email should enquiries go to?');
  }
  if (fkeys.has('payments') || fkeys.has('shop')) {
    const pp = of('payprovider');
    if (pp.length) push('payment', 'confirmed', pp[0].label, pp, '');
    else push('payment', 'missing', 'No account named', [], 'Which payment account or gateway (for example Razorpay or UPI) should payments go to?');
  }

  // Style
  const st = of('style');
  const vs = vagueOf('style');
  if (vs) push('style', 'unclear', `“${vs.vagueWord}” can mean two things`, st.length ? [vs, ...st] : [vs], readingQuestion(vs.vagueWord!, vs.vague!), vs);
  else if (st.length) push('style', 'confirmed', st[0].label, st, '');
  else push('style', 'missing', 'No example given', [], 'Can you share one or two websites whose look you like?');

  // Budget
  const bg = of('budget');
  const vb = vagueOf('budget');
  if (bg.length) push('budget', 'confirmed', bg[0].label, bg, '');
  else if (vb) push('budget', 'unclear', `“${vb.vagueWord}” gives no amount`, [vb], `You said “${vb.vagueWord}”. What budget range should we plan for?`, vb);
  else push('budget', 'missing', 'No amount given', [], 'What budget do you have in mind?');

  const simple: [DecisionKey, Point['kind'], string][] = [
    ['domain', 'domain', 'Do you already have a domain name and hosting, or should we arrange them?'],
    ['approver', 'approver', 'Who will approve the design and the final site?'],
    ['done', 'done', 'What will count as finished: for example, live on your domain with every page approved?'],
  ];
  for (const [key, kind, q] of simple) {
    const ps = of(kind);
    if (ps.length) push(key, ps[0].status === 'confirmed' ? 'confirmed' : 'unclear', ps[0].label, ps, ps[0].status === 'confirmed' ? '' : q);
    else push(key, 'missing', 'Not said', [], q);
  }
  return out;
}

function deliverables(points: Point[], decisions: Decision[]): Deliverable[] {
  const open = new Set(decisions.filter(d => d.status !== 'confirmed').map(d => d.key));
  const out: Deliverable[] = [];
  const add = (label: string, needs: DecisionKey[], pointId?: string) =>
    out.push({ id: `d${out.length}`, label, needs, waiting: needs.filter(n => open.has(n)), pointId });
  const pages = points.filter(p => p.kind === 'pages');
  const count = points.find(p => p.kind === 'pagecount');
  if (pages.length) for (const pg of pages) for (const name of (pg.feature ?? '').split('|')) add(`${name} page`, NEEDS.page, pg.id);
  else if (count) add(`${count.feature} pages`, NEEDS.pages, count.id);
  else add('Website', NEEDS.website, points.find(p => p.kind === 'project')?.id);
  const seen = new Set<string>();
  for (const f of points.filter(p => p.kind === 'feature')) {
    if (seen.has(f.feature!)) continue;
    seen.add(f.feature!);
    if (pages.length && f.feature === 'gallery' && pages.some(p => /gallery/i.test(p.feature ?? ''))) continue;
    add(f.label, NEEDS[f.feature!] ?? ['deadline'], f.id);
  }
  return out;
}

function questions(decisions: Decision[], dels: Deliverable[], points: Point[], blocked: Blocked[]): Question[] {
  const unlocks = (k: DecisionKey) => dels.filter(d => d.waiting.includes(k)).length;
  const main: Question[] = decisions.filter(d => d.status !== 'confirmed' && d.question).map(d => ({
    id: `q-${d.key}`, text: d.question, decision: d.key, unlocks: unlocks(d.key), source: 'decision' as const, vague: d.vague && d.question.includes('(a)') ? d.vague : undefined,
  }));
  // Vague words that no decision already asks about
  const asked = new Set(decisions.map(d => d.vague).filter(Boolean));
  for (const p of points)
    if (p.vague && p.vagueWord && !asked.has(p.vague)) {
      asked.add(p.vague);
      main.push({ id: `q-v-${p.id}`, text: readingQuestion(p.vagueWord, p.vague), unlocks: 0, source: 'vague', vague: p.vague });
    }
  const pr = (k?: string) => { const i = PRIORITY.indexOf(k ?? 'done'); return i < 0 ? PRIORITY.length : i; };
  main.sort((a, b) => b.unlocks - a.unlocks || pr(a.decision) - pr(b.decision));
  const extra: Question[] = blocked.map(b => ({ id: `q-${b.id}`, text: b.question, unlocks: 0, source: 'blocked' as const }));
  return [...main, ...extra];
}

/** Runs the whole review: rules, optional AI proposals, the Proof Gate, decisions and the Start Map. */
export function analyze(request: string, aiProposals: Proposal[] = [], forced?: ProjectType): Analysis {
  const detected = detectType(request);
  const type = forced ?? detected;
  const pack = packOf(type);
  const points: Point[] = [];
  const blocked: Blocked[] = [];
  const packProposals: Proposal[] = [];
  for (const d of pack.add) {
    const m = findAll(request, d.evidence)[0];
    if (m) packProposals.push({ kind: 'pack', feature: d.key, label: `${d.label}: ${m.text}`, quote: m.text, source: 'rules' });
  }
  for (const p of [...extract(request), ...packProposals, ...aiProposals]) {
    const r = gate(request, p);
    if (!r.ok) { blocked.push(r.blocked); continue; }
    const dup = points.find(q => q.start < r.point.end && r.point.start < q.end);
    if (!dup) points.push(r.point);
  }
  for (const a of ASSUMPTIONS) {
    if (type !== 'website' && /Online payments|Contact form|domain|page text/i.test(a.claim)) continue;
    if (a.evidence.test(request)) continue;
    const r = gate(request, { kind: 'feature', label: a.claim, quote: '', source: 'rules' });
    if (!r.ok) blocked.push({ ...r.blocked, reason: 'Nothing in the request says this.', question: a.question, source: 'assumption' });
  }
  points.sort((a, b) => a.start - b.start);
  let decisions = decide(points).filter(d => !pack.drop.includes(d.key));
  for (const d of pack.add) {
    const p = points.find(x => x.kind === 'pack' && x.feature === d.key);
    DECISION_LABEL[d.key] = d.label;
    decisions.push(p
      ? { key: d.key, label: d.label, status: p.status === 'confirmed' ? 'confirmed' : 'unclear', detail: p.quote, pointIds: [p.id], question: p.status === 'confirmed' ? '' : d.question }
      : { key: d.key, label: d.label, status: 'missing', detail: 'Not said', pointIds: [], question: d.question });
  }
  let dels: Deliverable[];
  if (pack.deliverables) {
    const open = new Set(decisions.filter(d => d.status !== 'confirmed').map(d => d.key));
    const have = new Set(decisions.map(d => d.key));
    dels = pack.deliverables.map(([label, needs], i) => {
      const n = needs.filter(k => have.has(k));
      return { id: `d${i}`, label, needs: n, waiting: n.filter(k => open.has(k)) };
    });
  } else dels = deliverables(points, decisions);
  return { request, type, detected, points, blocked, decisions, deliverables: dels, questions: questions(decisions, dels, points, blocked) };
}
