import { describe, expect, it } from 'vitest';
import { analyze } from '../src/lib/analyze';
import { detectType } from '../src/lib/packs';
import { parseReply } from '../src/lib/reply';
import { readEmail, lineOf } from '../src/lib/email';
import { SAMPLES } from '../src/lib/samples';

describe('project types', () => {
  it('detects logo, video, app and website requests', () => {
    expect(detectType('Need a logo for my cafe, 3 options, PNG and SVG')).toBe('logo');
    expect(detectType('Edit 4 reels for Instagram, 30 sec each, with music')).toBe('video');
    expect(detectType('We want an Android app with OTP login')).toBe('app');
    expect(detectType('Build a modern website quickly.')).toBe('website');
    expect(detectType('I need 4 reels edited for my fitness page on Instagram')).toBe('video');
  });
  it('uses logo decisions, quotes the client and invents nothing', () => {
    const req = 'Need a logo for my cafe, 3 options, PNG and SVG, for the signboard and Instagram.';
    const a = analyze(req);
    const d = Object.fromEntries(a.decisions.map(x => [x.key, x]));
    expect(a.type).toBe('logo');
    expect(d.concepts.status).toBe('confirmed');
    expect(d.formats.status).toBe('confirmed');
    expect(d.rights.status).toBe('missing');
    expect(analyze('Need a logo, 3 options. Need it by 5 January.').decisions.find(x => x.key === 'deadline')!.status).toBe('confirmed');
    expect(d.pagelist).toBeUndefined();
    for (const p of a.points) expect(req.slice(p.start, p.end)).toBe(p.quote);
  });
  it('can be changed by hand', () => {
    expect(analyze('Need a logo and a website', [], 'website').type).toBe('website');
  });
});

describe('Client Reply Loop', () => {
  const a = analyze(SAMPLES[0].text);
  const asked = a.questions.filter(q => q.source !== 'blocked').slice(0, 7);
  it('matches numbered answers to the questions that were sent', () => {
    const r = parseReply('1: 10 January, 2: Home, Collections, About, Gallery, Contact', asked, a);
    expect(r.matches.map(m => m.n)).toEqual([1, 2]);
    expect(r.matches[0].question).toBe(asked[0]);
    expect(r.matches[0].value).toBe('10 January');
  });
  it('turns a or b into the reading the client picked', () => {
    const i = asked.findIndex(q => q.vague);
    expect(i).toBeGreaterThan(-1);
    const r = parseReply(`${i + 1}: b`, asked, a);
    expect(r.matches[0].value.length).toBeGreaterThan(3);
    expect(r.matches[0].value).not.toBe('b');
  });
  it('keeps lines it cannot match', () => {
    expect(parseReply('thanks, will call you', asked, a).unmatched.length).toBe(1);
  });
});

describe('email import', () => {
  it('reads the plain text of an email and finds line numbers', () => {
    const eml = 'From: Rahul <r@x.in>\nSubject: New website\nContent-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: quoted-printable\n\nHi,\nWe need 4 pages and a photo gallery.=\n Budget =E2=82=B925,000.\n\nOn Mon, someone wrote:\n> old text';
    const r = readEmail(eml, 'mail.eml');
    expect(r.subject).toBe('New website');
    expect(r.text).toContain('Budget ₹25,000');
    expect(r.text).not.toContain('old text');
    expect(lineOf(r.text, r.text.indexOf('4 pages'))).toBe(2);
  });
});
