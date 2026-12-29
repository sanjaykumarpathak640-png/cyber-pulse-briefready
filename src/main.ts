import '@fontsource-variable/inter';
import '@fontsource-variable/newsreader';
import './style.css';
import { analyze } from './lib/analyze';
import { gate } from './lib/gate';
import { aiProposals, aiStatus, gateTestProposals } from './lib/ai';
import { briefFields, briefText, checklist, questionMessage, TBC } from './lib/brief';
import { SAMPLES } from './lib/samples';
import { esc } from './lib/text';
import { vagueByKey } from './lib/vocab';
import type { Analysis, Point, Proposal, Question } from './lib/types';
import { PACKS, type ProjectType } from './lib/packs';
import { parseReply, type ReplyMatch } from './lib/reply';
import { readEmail, lineOf } from './lib/email';
import type { Answers } from './lib/brief';

type Tab = 'review' | 'map' | 'brief' | 'questions' | 'reply';
interface Saved {
  request: string;
  overrides: Record<string, string>;
  ticks: Record<string, boolean>;
  extra: { id: string; text: string; done: boolean }[];
  qPick: Record<string, boolean>;
  type?: ProjectType;
  answers?: Answers;
  versions?: { v: number; at: string; changes: string[] }[];
  source?: { name: string; subject?: string; from?: string };
}

const KEY = 'cyberpulse-briefready-v1';
const MAX = 5000;
const MAIN_Q = 7;

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s && typeof s.request === 'string') return { overrides: {}, ticks: {}, extra: [], qPick: {}, ...s };
  } catch { /* storage may be blocked */ }
  return { request: SAMPLES[0].text, overrides: {}, ticks: {}, extra: [], qPick: {} };
}

let saved = load();
let theme: 'dark' | 'light' = (() => { try { return (localStorage.getItem(KEY + '-theme') as any) || 'dark'; } catch { return 'dark'; } })();
document.documentElement.dataset.theme = theme;
let tab: Tab = 'review';
let editing = false;
let selected: string | null = null;
let ai: Proposal[] = [];
let aiOn = false;
let aiBusy = false;
let gateTest: { label: string; quote: string; ok: boolean; why: string }[] | null = null;
let a: Analysis = analyze(saved.request, [], saved.type);
let replyText = '';
let replyCheck: { matches: ReplyMatch[]; unmatched: string[] } | null = null;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* ignore */ }
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const app = $('#app');

function announce(msg: string) {
  const el = $('#live');
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout((t as any)._h);
  (t as any)._h = setTimeout(() => t.classList.remove('show'), 1800);
}

async function copy(text: string, what: string) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  announce(`${what} copied`);
}

function rerun() {
  a = analyze(saved.request, ai, saved.type);
  gateTest = null;
}

/* ---------- request panel ---------- */

function highlighted(): string {
  const req = a.request;
  let html = '', at = 0;
  for (const p of a.points) {
    if (p.start < at) continue;
    html += esc(req.slice(at, p.start));
    const cls = p.status === 'confirmed' ? 'm-ok' : 'm-un';
    html += `<mark class="${cls}${selected === p.id ? ' sel' : ''}" data-pt="${p.id}" tabindex="0" title="${p.status === 'confirmed' ? 'Confirmed' : 'Unclear'}: ${esc(p.label)}">${esc(req.slice(p.start, p.end))}</mark>`;
    at = p.end;
  }
  return html + esc(req.slice(at));
}

function requestPanel(): string {
  const counts = {
    c: a.points.filter(p => p.status === 'confirmed').length,
    u: a.points.filter(p => p.status === 'unclear').length,
    m: a.decisions.filter(d => d.status === 'missing').length,
    b: a.blocked.length,
  };
  return `
  <section class="panel req" aria-labelledby="req-h">
    <div class="panel-head">
      <h2 id="req-h">Client’s request</h2>
      <button class="btn small" id="toggle-edit">${editing ? 'Cancel' : 'Paste a new request'}</button>
    </div>
    <div class="types" role="group" aria-label="Project type"><span class="mini">Project type:</span>
      ${PACKS.map(p => `<button class="chip small${a.type === p.id ? ' on' : ''}" data-type="${p.id}">${esc(p.label)}${a.detected === p.id ? ' ✓' : ''}</button>`).join('')}
    </div>
    <p class="mini" style="margin:-4px 0 12px">✓ = found from the request. Change it if it is wrong.</p>
    ${saved.source ? `<p class="src-chip">From email: <b>${esc(saved.source.subject || saved.source.name)}</b>${saved.source.from ? ` · ${esc(saved.source.from)}` : ''}</p>` : ''}
    ${editing ? `
      <label class="sr" for="req-input">Paste the client’s message</label>
      <textarea id="req-input" maxlength="${MAX}" rows="9" placeholder="Paste a WhatsApp message or email from the client…">${esc(saved.request)}</textarea>
      <div class="row between"><span class="hint" id="char-count">${saved.request.length} / ${MAX}</span>
      <span class="row gap"><label class="btn" for="eml">Import email (.eml or .txt)</label><input type="file" id="eml" accept=".eml,.txt,message/rfc822,text/plain" class="sr">
      <button class="btn primary" id="run">Review request</button></span></div>`
    : `<blockquote class="quote-view" id="quote-view">${highlighted()}</blockquote>
      <p class="legend"><span class="tag ok">Confirmed</span> the client said it · <span class="tag un">Unclear</span> said, but vague. Click a highlight to find its point.</p>`}
    <dl class="counts">
      <div><dt>Confirmed</dt><dd>${counts.c}</dd></div>
      <div><dt>Unclear</dt><dd>${counts.u}</dd></div>
      <div><dt>Missing</dt><dd>${counts.m}</dd></div>
      <div><dt>Blocked</dt><dd>${counts.b}</dd></div>
    </dl>
  </section>`;
}

/* ---------- review ---------- */

function pointCard(p: Point): string {
  const v = p.vague ? vagueByKey(p.vague) : undefined;
  const title = p.kind === 'vague' ? `“${esc(p.vagueWord ?? p.quote)}”` : esc(p.label);
  return `<li class="card pt ${p.status}${selected === p.id ? ' sel' : ''}" data-pt="${p.id}">
    <button class="pt-btn" data-pt="${p.id}" aria-label="Show in request: ${esc(p.label)}">
      <span class="pt-title">${title}</span>
      ${p.kind !== 'vague' ? `<span class="pt-quote">“${esc(p.quote)}”${saved.source ? ` · email, line ${lineOf(a.request, p.start)}` : ''}</span>` : ''}
      ${p.source === 'ai' ? '<span class="src">From AI, passed the Proof Gate</span>' : ''}
    </button>
    ${v ? `<div class="readings" aria-label="Two readings">
      <p class="mini">Two readings. Neither goes into the brief until the client picks one.</p>
      <div class="two">
        ${v.readings.map((r, i) => `<div class="reading"><b>${i ? 'B' : 'A'}. ${esc(r.title)}</b><span>${esc(r.changes)}</span></div>`).join('')}
      </div></div>` : ''}
  </li>`;
}

function reviewTab(): string {
  const conf = a.points.filter(p => p.status === 'confirmed');
  const unc = a.points.filter(p => p.status === 'unclear');
  const miss = a.decisions.filter(d => d.status === 'missing');
  return `
  <div class="cols3">
    <section aria-labelledby="h-c"><h3 id="h-c" class="col-h ok">Confirmed <span>${conf.length}</span></h3>
      <ul class="stack">${conf.map(pointCard).join('') || '<li class="empty">Nothing is stated clearly yet.</li>'}</ul></section>
    <section aria-labelledby="h-u"><h3 id="h-u" class="col-h un">Unclear <span>${unc.length}</span></h3>
      <ul class="stack">${unc.map(pointCard).join('') || '<li class="empty">No vague wording found.</li>'}</ul></section>
    <section aria-labelledby="h-m"><h3 id="h-m" class="col-h mi">Missing <span>${miss.length}</span></h3>
      <ul class="stack">${miss.map(d => `<li class="card missing"><span class="pt-title">${esc(d.label)}</span><span class="pt-note">${esc(d.detail)}</span></li>`).join('') || '<li class="empty">Every usual decision is covered.</li>'}</ul></section>
  </div>
  <section class="tray" aria-labelledby="h-b">
    <div class="row between wrap">
      <div><h3 id="h-b">Blocked tray <span class="pill">${a.blocked.length}</span></h3>
      <p class="mini">Details a generic draft would add on its own. The Proof Gate found no words for them in the request, so they stay out of the brief and become optional questions.</p></div>
      <button class="btn small ghost-light" id="gate-test">Test the Proof Gate with an AI answer</button>
    </div>
    <ul class="blocked">${a.blocked.map(b => `<li><s>${esc(b.claim)}</s><span>${esc(b.reason)}</span></li>`).join('')}</ul>
    ${gateTest ? `<div class="gate-test" role="region" aria-label="Proof Gate test">
      <p class="mini"><b>Test answer:</b> a made-up AI reply for this request with three planted mistakes. The gate checks each line with plain code.</p>
      <ul>${gateTest.map(g => `<li class="${g.ok ? 'pass' : 'fail'}"><b>${g.ok ? 'Passed' : 'Blocked'}</b> ${esc(g.label)}<span>${esc(g.why)}</span></li>`).join('')}</ul></div>` : ''}
  </section>`;
}

/* ---------- start map ---------- */

function mapTab(): string {
  const open = a.decisions.filter(d => d.status !== 'confirmed');
  const cols = open
    .map(d => ({ d, n: a.deliverables.filter(x => x.waiting.includes(d.key)).length }))
    .filter(c => c.n > 0)
    .sort((x, y) => y.n - x.n)
    .slice(0, 5);
  const ready = a.deliverables.filter(d => !d.waiting.length).length;
  return `
  <p class="lead-in">Each deliverable needs certain answers before work can start. The questions that free the most work go first. This ranking is fixed rules, not AI, so the same request always gives the same order.</p>
  <div class="scroll"><table class="map">
    <thead><tr><th scope="col">Deliverable</th>${cols.map(c => `<th scope="col">${esc(c.d.label)}</th>`).join('')}<th scope="col">Status</th></tr></thead>
    <tbody>
      ${a.deliverables.map(dl => `<tr><th scope="row">${esc(dl.label)}</th>${cols.map(c => dl.waiting.includes(c.d.key) ? '<td class="wait">Waiting</td>' : '<td class="nn">Not needed</td>').join('')}
        <td>${dl.waiting.length ? `<span class="tag un">Waiting on ${dl.waiting.length}</span>` : '<span class="tag ok">Can start now</span>'}</td></tr>`).join('')}
      <tr class="tot"><th scope="row">Items waiting</th>${cols.map(c => `<td>${c.n}</td>`).join('')}<td>${ready} of ${a.deliverables.length} can start</td></tr>
    </tbody>
  </table></div>
  ${cols.length ? `<p class="mini">Ask about <b>${esc(cols[0].d.label.toLowerCase())}</b> first: ${cols[0].n} of ${a.deliverables.length} items wait on it.</p>` : '<p class="mini">Nothing is waiting. Every deliverable can start.</p>'}`;
}

/* ---------- brief ---------- */

function briefTab(): string {
  const fields = briefFields(a, saved.overrides, saved.answers);
  const items = checklist(a, saved.ticks, saved.extra);
  return `
  <div class="row between wrap gap">
    <p class="lead-in">Built only from confirmed points. Anything else reads “${TBC}”. You can edit any field; edits are marked as yours, never as confirmed.</p>
    <div class="row gap">
      <button class="btn" id="copy-brief">Copy brief</button>
      <button class="btn" id="copy-md">Copy as Markdown</button>
      <button class="btn" id="download">Download .txt</button>
    </div>
  </div>
  <div class="fields">
    ${fields.map(f => `<div class="field ${f.status}">
      <label for="f-${f.key}">${esc(f.label)}</label>
      <div class="fv">
        <textarea id="f-${f.key}" data-field="${f.key}" rows="1">${esc(f.value)}</textarea>
        <span class="tag ${f.status === 'confirmed' ? 'ok' : f.status === 'answered' ? 'ans' : f.status === 'edited' ? 'ed' : 'tbc'}">${f.status === 'confirmed' ? 'Confirmed' : f.status === 'answered' ? `Client answered · v${f.version}` : f.status === 'edited' ? 'Edited by you' : 'To be confirmed'}</span>
        ${f.status === 'edited' ? `<button class="link" data-reset="${f.key}">Undo edit</button>` : ''}
      </div>
      ${f.quote && f.status === 'confirmed' ? `<p class="fq">Client wrote: “${esc(f.quote)}”</p>` : f.quote && f.status === 'answered' ? `<p class="fq">Client replied: “${esc(f.quote)}”</p>` : ''}
    </div>`).join('')}
  </div>
  <h3 class="sub">Deliverables checklist</h3>
  <ul class="check">
    ${items.map(i => `<li><label><input type="checkbox" data-tick="${esc(i.id)}" data-added="${i.added}" ${i.done ? 'checked' : ''}> ${esc(i.text)}</label>${i.added ? ' <span class="tag ed">Added by you</span> <button class="link" data-del="' + esc(i.id) + '">Remove</button>' : ''}</li>`).join('')}
  </ul>
  <form id="add-item" class="row gap add"><label class="sr" for="new-item">New checklist item</label>
    <input id="new-item" placeholder="Add an item, e.g. Testimonials section" maxlength="120"><button class="btn">Add</button></form>
  <h3 class="sub">Original request</h3>
  <blockquote class="orig">“${esc(a.request)}”</blockquote>`;
}

/* ---------- questions ---------- */

function picked(qid: string, i: number, source: string): boolean {
  if (qid in saved.qPick) return saved.qPick[qid];
  return source !== 'blocked' && i < MAIN_Q;
}

function chosenQuestions(): Question[] {
  const main = a.questions.filter(q => q.source !== 'blocked');
  const extra = a.questions.filter(q => q.source === 'blocked');
  return [...main.map((q, i) => ({ q, on: picked(q.id, i, q.source) })), ...extra.map(q => ({ q, on: picked(q.id, 99, q.source) }))].filter(x => x.on).map(x => x.q);
}

function replyTab(): string {
  const asked = chosenQuestions();
  const vs = saved.versions ?? [];
  return `
  <p class="lead-in">Paste what the client wrote back, for example “1: 10 January, 2: b”. Each numbered answer is matched to the question with that number in your message. Nothing changes until you apply it.</p>
  <div class="qgrid">
    <div>
      <label for="reply-in" class="msg-h">Client’s reply</label>
      <textarea id="reply-in" rows="7" placeholder="1: 10 January&#10;2: Home, Collections, About, Contact&#10;3: b">${esc(replyText)}</textarea>
      <div class="row gap" style="margin-top:10px"><button class="btn" id="reply-check" ${asked.length ? '' : 'disabled'}>Check the reply</button>
      ${replyCheck?.matches.length ? '<button class="btn primary" id="reply-apply">Apply to the brief</button>' : ''}</div>
      ${replyCheck ? `<ul class="qs" style="margin-top:14px">${replyCheck.matches.map(m => `<li><b>${m.n}. ${esc(m.question.text)}</b><span>Answer: “${esc(m.raw)}”${m.value !== m.raw ? ` → ${esc(m.value)}` : ''}</span>${m.clash ? `<span class="tag un">Clash: ${esc(m.clash)}</span>` : m.question.decision ? `<span class="tag ok">Fills “${esc(a.decisions.find(d => d.key === m.question.decision)?.label ?? '')}”</span>` : '<span class="tag tbc">Noted, no brief field</span>'}</li>`).join('')}
        ${replyCheck.unmatched.map(u => `<li><span>Not matched: “${esc(u)}”. Start the line with the question number.</span></li>`).join('')}</ul>` : ''}
    </div>
    <div>
      <p class="msg-h">Questions sent (${asked.length})</p>
      <ol class="mini" style="padding-left:20px">${asked.map(q => `<li>${esc(q.text)}</li>`).join('')}</ol>
      <h3 class="sub">Brief versions</h3>
      ${vs.length ? `<ul class="qs">${[...vs].reverse().map(v => `<li><b>v${v.v}</b> <span class="mini">${esc(v.at)}</span><span>${v.changes.map(esc).join('<br>')}</span></li>`).join('')}</ul>` : '<p class="mini">v1 is the brief from the request. Each applied reply makes a new version here.</p>'}
    </div>
  </div>`;
}

function questionsTab(): string {
  const main = a.questions.filter(q => q.source !== 'blocked');
  const extra = a.questions.filter(q => q.source === 'blocked');
  const chosen = [...main.map((q, i) => ({ q, on: picked(q.id, i, q.source) })), ...extra.map(q => ({ q, on: picked(q.id, 99, q.source) }))].filter(x => x.on).map(x => x.q.text);
  const row = (q: typeof main[0], i: number) => `<li><label><input type="checkbox" data-q="${q.id}" ${picked(q.id, i, q.source) ? 'checked' : ''}> <span>${esc(q.text)}</span></label>
    ${q.unlocks ? `<span class="tag blue">Frees ${q.unlocks} item${q.unlocks > 1 ? 's' : ''}</span>` : ''}</li>`;
  return `
  <div class="qgrid">
    <div>
      <p class="lead-in">Ranked by how much work waits on each answer. The first ${Math.min(MAIN_Q, main.length)} are ticked.</p>
      <ol class="qs">${main.map(row).join('')}</ol>
      ${extra.length ? `<h3 class="sub">From the Blocked tray <span class="mini">(tick if relevant)</span></h3><ul class="qs">${extra.map(q => row(q, 99)).join('')}</ul>` : ''}
    </div>
    <div class="msg">
      <label for="msg" class="msg-h">Message to send (${chosen.length} question${chosen.length === 1 ? '' : 's'})</label>
      <textarea id="msg" rows="14" readonly>${esc(questionMessage(chosen))}</textarea>
      <button class="btn primary" id="copy-q" ${chosen.length ? '' : 'disabled'}>Copy for WhatsApp or email</button>
    </div>
  </div>`;
}

/* ---------- shell ---------- */

const TABS: [Tab, string][] = [['review', 'Review'], ['map', 'Start Map'], ['brief', 'Brief and checklist'], ['questions', 'Questions'], ['reply', 'Client reply']];

function render() {
  const nQ = a.questions.filter(q => q.source !== 'blocked').length;
  app.innerHTML = `
  <header class="top">
    <div class="wrap-in bar">
      <div class="brand"><span class="logo" aria-hidden="true"></span><b>BriefReady</b><span class="by">by Cyber Pulse</span></div>
      <div class="row gap">
        <span class="status"><i aria-hidden="true"></i>${aiBusy ? 'AI reading…' : aiOn ? 'AI on · every line checked by the Proof Gate' : 'Rules only · text stays in this browser'}</span>
        <button class="btn small theme" id="theme" aria-label="Switch to ${theme === 'dark' ? 'light' : 'dark'} theme">${theme === 'dark' ? '☀ Light' : '☾ Dark'}</button>
      </div>
    </div>
    <div class="stripe" aria-hidden="true"></div>
    <div class="wrap-in hero">
      <h1>No proof, <em>no entry.</em></h1>
      <p>Paste a client’s message. BriefReady keeps only what the client really said in the brief, shows what is vague or missing, and ranks the questions to send.</p>
      <ul class="keys"><li><i class="k-ok"></i>Confirmed points quote the client word for word</li><li><i class="k-un"></i>Vague words get two readings</li><li><i class="k-mi"></i>Missing decisions become ranked questions</li></ul>
      <div class="samples" role="group" aria-label="Try a sample"><span>Try a sample</span>
        ${SAMPLES.map(s => `<button class="chip${saved.request === s.text ? ' on' : ''}" data-sample="${s.id}">${esc(s.name)}</button>`).join('')}
      </div>
    </div>
  </header>
  <main class="wrap-in grid">
    ${requestPanel()}
    <section class="panel out">
      <div role="tablist" class="tabs" aria-label="Result">
        ${TABS.map(([id, label]) => `<button role="tab" id="tab-${id}" aria-selected="${tab === id}" aria-controls="tp" tabindex="${tab === id ? 0 : -1}" data-tab="${id}">${label}${id === 'questions' ? ` <span class="n">${Math.min(nQ, MAIN_Q)}</span>` : ''}</button>`).join('')}
      </div>
      <div id="tp" role="tabpanel" aria-labelledby="tab-${tab}" tabindex="0">
        ${tab === 'review' ? reviewTab() : tab === 'map' ? mapTab() : tab === 'brief' ? briefTab() : tab === 'questions' ? questionsTab() : replyTab()}
      </div>
    </section>
  </main>
  <footer class="wrap-in foot">BriefReady by Team Cyber Pulse. A draft to check with the client, not a contract. Sample businesses are fictional.</footer>`;
  autosize();
}

function autosize() {
  document.querySelectorAll<HTMLTextAreaElement>('.fv textarea').forEach(t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
}

function selectPoint(id: string) {
  selected = selected === id ? null : id;
  if (tab !== 'review') tab = 'review';
  render();
  const m = document.querySelector<HTMLElement>(`mark[data-pt="${id}"]`);
  const c = document.querySelector<HTMLElement>(`li.pt[data-pt="${id}"]`);
  m?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  c?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

async function review(text: string, keepSource = false) {
  saved = { request: text.slice(0, MAX), overrides: {}, ticks: {}, extra: [], qPick: {}, source: keepSource ? saved.source : undefined };
  replyText = ''; replyCheck = null; tab = 'review';
  ai = [];
  editing = false; selected = null;
  rerun(); save(); render();
  announce(`Reviewed: ${a.points.length} points, ${a.blocked.length} blocked`);
  if (aiOn) {
    aiBusy = true; render();
    const got = await aiProposals(saved.request);
    aiBusy = false;
    if (saved.request === text.slice(0, MAX)) { ai = got; rerun(); }
    render();
  }
}

app.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('button, mark, [data-tab]');
  if (!el) return;
  if (el.dataset.sample) { const s = SAMPLES.find(x => x.id === el.dataset.sample)!; void review(s.text); return; }
  if (el.dataset.tab) { tab = el.dataset.tab as Tab; render(); $<HTMLElement>(`#tab-${tab}`).focus(); return; }
  if (el.dataset.pt) { selectPoint(el.dataset.pt); return; }
  if (el.dataset.type) { saved.type = el.dataset.type as ProjectType; rerun(); save(); render(); announce(`Project type: ${el.textContent}`); return; }
  if (el.dataset.reset) { delete saved.overrides[el.dataset.reset]; save(); render(); return; }
  if (el.dataset.del) { saved.extra = saved.extra.filter(x => x.id !== el.dataset.del); save(); render(); return; }
  switch (el.id) {
    case 'theme': theme = theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = theme; try { localStorage.setItem(KEY + '-theme', theme); } catch { /* ignore */ } render(); break;
    case 'reply-check': {
      replyText = $<HTMLTextAreaElement>('#reply-in').value;
      replyCheck = parseReply(replyText, chosenQuestions(), a);
      render(); break;
    }
    case 'reply-apply': {
      if (!replyCheck) break;
      const vs = saved.versions ?? [];
      const v = (vs.length ? vs[vs.length - 1].v : 1) + 1;
      const answers = saved.answers ?? {};
      const changes: string[] = [];
      for (const m of replyCheck.matches) {
        const k = m.question.decision;
        if (!k) { changes.push(`Noted: ${m.raw}`); continue; }
        const label = a.decisions.find(d => d.key === k)?.label ?? k;
        const old = answers[k]?.value ?? (a.decisions.find(d => d.key === k)?.status === 'confirmed' ? a.decisions.find(d => d.key === k)!.detail : TBC);
        answers[k] = { value: m.value, quote: m.raw, v };
        delete saved.overrides[k];
        changes.push(`${label}: ${old} → ${m.value}${m.clash ? ' (clash with the request)' : ''}`);
      }
      saved.answers = answers;
      saved.versions = [...vs, { v, at: new Date().toLocaleString(), changes }];
      replyCheck = null; replyText = '';
      save(); tab = 'brief'; render(); announce(`Brief updated to v${v}`); break;
    }
    case 'toggle-edit': editing = !editing; render(); if (editing) $<HTMLTextAreaElement>('#req-input').focus(); break;
    case 'run': { const t = $<HTMLTextAreaElement>('#req-input').value.trim(); if (t) void review(t); else announce('Paste a request first'); break; }
    case 'copy-brief': void copy(briefText(a, briefFields(a, saved.overrides, saved.answers), checklist(a, saved.ticks, saved.extra), false), 'Brief'); break;
    case 'copy-md': void copy(briefText(a, briefFields(a, saved.overrides, saved.answers), checklist(a, saved.ticks, saved.extra), true), 'Markdown brief'); break;
    case 'download': {
      const blob = new Blob([briefText(a, briefFields(a, saved.overrides, saved.answers), checklist(a, saved.ticks, saved.extra), false)], { type: 'text/plain' });
      const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = 'project-brief.txt'; l.click(); URL.revokeObjectURL(u);
      break;
    }
    case 'copy-q': void copy(($<HTMLTextAreaElement>('#msg')).value, 'Questions'); break;
    case 'gate-test': {
      const real = a.points.find(p => p.status === 'confirmed')?.quote;
      gateTest = gateTestProposals(a.request, real).map(p => {
        const r = gate(a.request, p);
        return { label: p.label.replace(/^AI: /, ''), quote: p.quote, ok: r.ok, why: r.ok ? `Quote found: “${r.point.quote}”` : r.blocked.reason };
      });
      render();
      break;
    }
  }
});

app.addEventListener('keydown', e => {
  const t = e.target as HTMLElement;
  if (t.matches('mark[data-pt]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectPoint(t.dataset.pt!); }
  if (t.matches('[role=tab]') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    const i = TABS.findIndex(([id]) => id === tab);
    tab = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length][0];
    render(); $<HTMLElement>(`#tab-${tab}`).focus();
  }
  if (t.id === 'req-input' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { $<HTMLButtonElement>('#run').click(); }
});

app.addEventListener('input', e => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'req-input') { $('#char-count').textContent = `${t.value.length} / ${MAX}`; return; }
  if (t.dataset.field) { saved.overrides[t.dataset.field] = t.value; save(); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
});

app.addEventListener('change', e => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'eml' && t.files?.[0]) {
    const f = t.files[0];
    if (f.size > 2_000_000) { announce('That file is too large'); return; }
    f.text().then(raw => {
      const r = readEmail(raw, f.name);
      if (!r.text) { announce('No text found in that file'); return; }
      saved.source = { name: r.name, subject: r.subject, from: r.from };
      void review(r.text, true);
    });
    return;
  }
  if (t.dataset.field) { render(); return; }
  if (t.dataset.tick !== undefined) {
    if (t.dataset.added === 'true') { const x = saved.extra.find(i => i.id === t.dataset.tick); if (x) x.done = t.checked; }
    else saved.ticks[t.dataset.tick] = t.checked;
    save(); return;
  }
  if (t.dataset.q) { saved.qPick[t.dataset.q] = t.checked; save(); render(); }
});

app.addEventListener('submit', e => {
  e.preventDefault();
  const inp = $<HTMLInputElement>('#new-item');
  const v = inp.value.trim();
  if (!v) return;
  saved.extra.push({ id: `x${Date.now()}`, text: v, done: false });
  save(); render();
  $<HTMLInputElement>('#new-item').focus();
});

render();
aiStatus().then(async on => {
  aiOn = on;
  if (!on) { render(); return; }
  const text = saved.request;
  aiBusy = true; render();
  const got = await aiProposals(text);
  aiBusy = false;
  if (saved.request === text) { ai = got; rerun(); }
  render();
});
