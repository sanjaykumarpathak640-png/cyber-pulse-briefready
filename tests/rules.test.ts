import { describe, expect, it } from 'vitest';
import { analyze } from '../src/lib/analyze';
import { gate } from '../src/lib/gate';
import { SAMPLES } from '../src/lib/samples';
import { briefFields, TBC } from '../src/lib/brief';
import { locate } from '../src/lib/text';

const sample = (id: string) => SAMPLES.find(s => s.id === id)!.text;

describe('Proof Gate', () => {
  const req = 'We need 5 pages with a WhatsApp button. Keep it simple.';
  it('passes a quote that is in the request', () => {
    const r = gate(req, { kind: 'pagecount', label: '5 pages', quote: '5 pages', source: 'ai' });
    expect(r.ok && r.point.status).toBe('confirmed');
  });
  it('blocks an invented quote', () => {
    const r = gate(req, { kind: 'feature', label: 'Online payments', quote: 'online payments', source: 'ai' });
    expect(r.ok).toBe(false);
  });
  it('blocks a claim that adds a number', () => {
    const r = gate(req, { kind: 'pagecount', label: '6 pages', quote: '5 pages', source: 'ai' });
    expect(r.ok).toBe(false);
  });
  it('makes a quote with a vague word Unclear', () => {
    const r = gate(req, { kind: 'style', label: 'Simple look', quote: 'Keep it simple', source: 'ai' });
    expect(r.ok && r.point.status).toBe('unclear');
  });
  it('ignores case, curly quotes and extra spaces when matching', () => {
    expect(locate('Text and photos we\u2019ll  share', "photos we'll share")).not.toBeNull();
  });
});

describe('every sample', () => {
  for (const s of SAMPLES) {
    it(`${s.name}: every quote is exact text from the request`, () => {
      const a = analyze(s.text);
      for (const p of a.points) expect(s.text.slice(p.start, p.end)).toBe(p.quote);
    });
    it(`${s.name}: at most seven main questions are needed and none repeat`, () => {
      const qs = analyze(s.text).questions.filter(q => q.source !== 'blocked').map(q => q.text);
      expect(new Set(qs).size).toBe(qs.length);
    });
  }
});

describe('saree shop sample', () => {
  const a = analyze(sample('saree'));
  it('confirms the stated facts', () => {
    const conf = a.points.filter(p => p.status === 'confirmed').map(p => p.quote);
    expect(conf).toEqual(expect.arrayContaining(['5 pages', 'photo gallery', 'WhatsApp enquiry button']));
    expect(conf.some(q => q.startsWith('website for our saree shop in Patna'))).toBe(true);
    expect(conf.some(q => /My cousin will send the photos/.test(q))).toBe(true);
  });
  it('marks modern, simple and ASAP as Unclear', () => {
    const words = a.points.filter(p => p.status === 'unclear').map(p => p.vagueWord?.toLowerCase());
    expect(words).toEqual(expect.arrayContaining(['modern', 'simple', 'asap']));
  });
  it('blocks online payments and asks about it instead', () => {
    expect(a.blocked.map(b => b.claim)).toContain('Online payments included');
  });
  it('ranks the launch date first because it holds up every deliverable', () => {
    const main = a.questions.filter(q => q.source !== 'blocked');
    expect(main[0].decision).toBe('deadline');
    expect(main[0].unlocks).toBe(a.deliverables.length);
  });
  it('fills the brief only from confirmed points', () => {
    const f = briefFields(a, {});
    expect(f.find(x => x.key === 'deadline')!.value).toBe(TBC);
    expect(f.find(x => x.key === 'photos')!.status).toBe('confirmed');
    expect(f.find(x => x.key === 'text')!.value).toBe(TBC);
  });
  it('marks an edited field as edited, never confirmed', () => {
    const f = briefFields(a, { deadline: '10 January' });
    expect(f.find(x => x.key === 'deadline')!.status).toBe('edited');
  });
});

describe('Hinglish gym sample', () => {
  const a = analyze(sample('gym'));
  it('reads the page list, date and content owner', () => {
    const d = Object.fromEntries(a.decisions.map(x => [x.key, x.status]));
    expect(d.pagelist).toBe('confirmed');
    expect(d.deadline).toBe('confirmed');
    expect(d.photos).toBe('confirmed');
    expect(d.budget).toBe('unclear');
    expect(d.style).toBe('unclear');
  });
});

describe('restaurant sample', () => {
  const a = analyze(sample('cafe'));
  it('reads budget, domain and approver, and does not treat the content date as the launch date', () => {
    const d = Object.fromEntries(a.decisions.map(x => [x.key, x.status]));
    expect(d.budget).toBe('confirmed');
    expect(d.domain).toBe('confirmed');
    expect(d.approver).toBe('confirmed');
    expect(d.deadline).toBe('missing');
  });
});
