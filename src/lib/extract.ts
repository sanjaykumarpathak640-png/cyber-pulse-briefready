import type { Proposal } from './types';
import { cap, findAll, inside, overlaps, sentenceAt, sentences, type Span } from './text';
import { VAGUE } from './vocab';

interface Hit extends Span { p: Proposal }

const NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8,
};

const M = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE = new RegExp(
  `(?:\\b(?:by|before|on|till|until|latest by)\\s+)?(?:\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${M})\\b|\\b(?:${M})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?\\b|\\b(?:next\\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b|\\bend of (?:the |this |next )?month\\b|\\bmonth end\\b|\\bwithin\\s+\\d+\\s+(?:days?|weeks?)\\b|\\b\\d+\\s+(?:din|days?|hafte|weeks?)\\s+(?:me|mein|in)\\b)(?:\\s+tak\\b)?`, 'i');

const PAGE_NAMES = /\b(?:home|about(?: us)?|contact(?: us)?|gallery|services|products|courses|faculty|menu|blog|pricing|plans|faq|testimonials|careers|shop|team|trainers|portfolio|admissions?|book a table|reservations?|events|collections?|doctors|treatments)\b/i;

const FEATURES: { key: string; re: RegExp; label: (m: string) => string }[] = [
  { key: 'whatsapp', re: /\bwhats ?app(?:\s+(?:enquiry|inquiry|chat|order|booking|contact))?(?:\s+(?:button|link|icon))?(?:\s+(?:pe|par) booking)?/i,
    label: m => /booking/i.test(m) ? 'Booking through WhatsApp' : cap(m.replace(/whats ?app/i, 'WhatsApp')) },
  { key: 'form', re: /\b(?:contact|enquiry|inquiry|admission|registration|booking) form\b/i, label: m => cap(m.toLowerCase()) },
  { key: 'booking', re: /\b(?:online\s+)?(?:table |appointment |slot )?booking\b|\bbook (?:a|an) (?:table|appointment|slot)\b/i, label: m => cap(m.toLowerCase()) },
  { key: 'payments', re: /\b(?:online\s+)?(?:payments?|payment gateway)\b|\bfees? (?:online|bhi le sake)\b|\bpay (?:online|fees)\b/i, label: () => 'Online payments' },
  { key: 'gallery', re: /\b(?:photo |image |picture )?gallery\b/i, label: m => cap(m.toLowerCase()) },
  { key: 'login', re: /\b(?:student |member |customer |user )?(?:login|log in|sign[- ]?in)\b/i, label: m => cap(m.toLowerCase()) },
  { key: 'blog', re: /\bblog\b/i, label: () => 'Blog' },
  { key: 'map', re: /\b(?:google )?map\b/i, label: m => cap(m.replace(/google/i, 'Google')) },
  { key: 'reviews', re: /\b(?:customer )?(?:reviews|testimonials)\b/i, label: m => cap(m.toLowerCase()) },
  { key: 'prices', re: /\b(?:price list|prices|pricing|(?:membership )?plans? ka price)\b/i, label: () => 'Prices shown on the site' },
  { key: 'language', re: /\b(?:hindi and english|english and hindi|bilingual|hindi bhi)\b/i, label: () => 'Hindi and English' },
  { key: 'shop', re: /\b(?:online (?:store|shop)|e-?commerce|add to cart)\b/i, label: () => 'Online shop' },
];

const DEADLINE_CONTEXT = /\b(?:live|launch|ready|deadline|complete|finish|done|deliver|chahiye|ho jaye|ho jana|site|website)\b/i;
const HANDOVER = /\b(?:send|share|provide|give|bhej|de denge|de dunga|de dungi)\w*/i;

function hinglishOwner(s: string): string {
  return s.replace(/\b(?:our|my|hamare|humare|mere|meri|apne)\b/gi, "the client's");
}

/** Reads a request with fixed rules and proposes points, each with its exact words. */
export function extract(req: string): Proposal[] {
  const hits: Hit[] = [];
  const add = (s: Span, p: Omit<Proposal, 'quote' | 'source'>) => {
    if (hits.some(h => overlaps(h, s))) return;
    hits.push({ ...s, p: { ...p, quote: s.text, source: 'rules' } });
  };

  // Project: an English "website for ..." first, then Hinglish "hamare gym ke liye", then a bare "website"
  const projEn = findAll(req, /\b(?:website|web ?site|landing page|online store|web app|mobile app)\b\s+(?:for|of)\s+(?:our|my|the|a|an)\s+[^.!?\n,]{2,40}/i)[0];
  const projHi = findAll(req, /\b(?:hamare|humare|mere|meri|apne)\s+[a-z]+(?:\s[a-z]+)?\s+ke liye\b/i)[0];
  const projBare = findAll(req, /\b(?:website|web ?site|landing page|online store|web app|mobile app)\b/i)[0];
  if (projEn) add(projEn, { kind: 'project', label: cap(hinglishOwner(projEn.text)) });
  else if (projHi && projBare) add(projHi, { kind: 'project', label: `Website for ${hinglishOwner(projHi.text).replace(/\s+ke liye/i, '')}` });
  else if (projBare) add(projBare, { kind: 'project', label: cap(projBare.text.toLowerCase()) });

  // Features first, so that "photo gallery" is a feature and not a page name.
  for (const f of FEATURES)
    for (const s of findAll(req, f.re)) add(s, { kind: 'feature', feature: f.key, label: f.label(s.text) });

  // Page count
  for (const s of findAll(req, /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|chaar|char|paanch|panch|chhe|saat|aath)\s*-?\s*(?:pages?|pej)\b/i)) {
    const w = s.text.match(/^\S+/)![0].toLowerCase();
    const n = /\d/.test(w) ? parseInt(w, 10) : NUM[w];
    add(s, { kind: 'pagecount', label: `${n} pages`, feature: String(n) });
  }

  // Page names, only in sentences that talk about pages
  for (const sen of sentences(req)) {
    if (!/\bpages?\b|\bpej\b/i.test(sen.text)) continue;
    const names = findAll(sen.text, PAGE_NAMES)
      .map(n => ({ start: sen.start + n.start, end: sen.start + n.end, text: n.text }))
      .filter(n => !hits.some(h => overlaps(h, n)));
    if (!names.length) continue;
    let end = names[names.length - 1].end;
    const after = req.slice(end).match(/^\s+pages?\b/i);
    if (after) end += after[0].length;
    const span = { start: names[0].start, end, text: req.slice(names[0].start, end) };
    if (hits.some(h => overlaps(h, span))) continue;
    const list = names.map(n => cap(n.text.toLowerCase()));
    add(span, { kind: 'pages', label: `Pages: ${list.join(', ')}`, feature: list.join('|') });
  }

  // Who supplies content
  const ownerRes = [
    /\b(?:text|content|photos?|pictures|images)(?:\s+and\s+(?:text|content|photos?|pictures|images))?\s+(?:we|i)(?:'ll|\s+will)\s+(?:share|send|provide|give)\b[^.!?\n]{0,25}/i,
    /\b(?:i|we|my\s+[a-z]+|our\s+[a-z]+)\s+(?:will|shall|can)\s+(?:send|provide|give|share|write|supply)\b[^.!?\n]{0,45}/i,
    /\b(?:i|we)'ll\s+(?:send|provide|give|share|write)\b[^.!?\n]{0,45}/i,
    /\b(?:photos?|pics?|images|text|content)(?:\s+(?:aur|and)\s+(?:photos?|pics?|images|text|content))?\s+(?:main|hum|mera\s+[a-z]+|meri\s+[a-z]+)\s+(?:bhej|de)\s*(?:dunga|dungi|denge|dega|degi|enge|unga|ungi)\b/i,
    /\b(?:main|hum)\s+(?:photos?|pics?|text|content)[^.!?\n]{0,20}?(?:bhej|de)\s*(?:dunga|dungi|denge)\b/i,
  ];
  for (const re of ownerRes)
    for (const s of findAll(req, re)) {
      const photo = /photo|pic|image|tasveer/i.test(s.text);
      const text = /\btext\b|content|matter|write|copy/i.test(s.text);
      const what = photo && text ? 'the text and photos' : photo ? 'the photos' : text ? 'the text' : 'the content';
      add(s, { kind: photo && !text ? 'photos' : 'text', feature: photo && text ? 'both' : undefined, label: `Client's side supplies ${what}` });
    }

  // Dates
  for (const s of findAll(req, DATE)) {
    if (hits.some(h => inside(s, h))) continue;
    const sen = sentenceAt(req, s.start).text;
    const isDeadline = (DEADLINE_CONTEXT.test(sen) || /^(?:by|before|till|until|latest by)\b/i.test(s.text) || /\bneed (?:it|this)\b/i.test(sen)) && !HANDOVER.test(sen);
    add(s, { kind: isDeadline ? 'deadline' : 'date', label: isDeadline ? `Live by ${s.text.replace(/^(?:by|before|on|till|until|latest by)\s+/i, '').replace(/\s+tak$/i, '')}` : `Date mentioned: ${s.text}` });
  }

  // Budget
  for (const s of findAll(req, /(?:₹|\brs\.?|\binr)\s?\d[\d,]*(?:\s?k)?\b|\b\d[\d,]*\s?(?:rupees|k budget)\b|\bbudget\s+(?:is|of|hai|:)?\s*(?:₹|rs\.?)?\s?\d[\d,]*k?\b/i))
    add(s, { kind: 'budget', label: `Budget: ${s.text.replace(/^budget\s+(?:is|of|hai|:)?\s*/i, '')}` });

  // Domain and hosting
  for (const s of findAll(req, /\b(?:we|i)\s+(?:already\s+)?(?:have|own|bought)\s+(?:a\s+|the\s+|our\s+)?(?:domain|hosting)(?:\s+(?:name\s+)?[a-z0-9-]+\.(?:com|in|co\.in|org|net))?|\bdomain\s+(?:hai|already hai|le liya hai)\b|\b(?:domain|hosting)\s+(?:is|:)\s+[a-z0-9-]+\.(?:com|in|co\.in|org|net)\b/i)) {
    const name = s.text.match(/[a-z0-9-]+\.(?:com|in|co\.in|org|net)\b/i);
    add(s, { kind: 'domain', label: name ? `Client already has the domain ${name[0]}` : 'Client already has a domain' });
  }

  // Style references
  for (const s of findAll(req, /\b(?:like|similar to)\s+(?:our\s+(?:old|current|existing)\s+(?:one|site|website)|[a-z0-9-]+\.(?:com|in|org|net)\b)|\b[a-z0-9-]+\.(?:com|in)\s+(?:jaisa|jaise|jaisi)\b|\b(?:red|blue|green|black|white|gold|golden|maroon|pink|orange|yellow|purple)(?:\s+(?:and|aur)\s+(?:red|blue|green|black|white|gold|golden|maroon|pink|orange|yellow|purple))?\s+(?:colou?rs?|theme)\b/i))
    add(s, { kind: 'style', label: /colou?r|theme/i.test(s.text) ? `Colours: ${s.text}` : `Style example: ${s.text.replace(/^(?:like|similar to)\s+/i, '')}` });

  // Approver
  for (const re of [
    /\b(?:my|our|the)\s+(?:manager|partner|owner|boss|father|papa|brother|wife|husband|director|principal)(?:\s+[A-Z][a-z]+)?\s+will\s+(?:approve|sign off|check|finali[sz]e)\b[^.!?\n]{0,25}/i,
    /\bapproval (?:from|by)\s+[^.!?\n,]{1,25}/i,
  ])
    for (const s of findAll(req, re)) add(s, { kind: 'approver', label: `Approval: ${s.text}` });

  // Definition of done
  for (const s of findAll(req, /\b(?:done|finished|complete)\s+(?:when|once)\b[^.!?\n]{3,60}/i))
    add(s, { kind: 'done', label: `Finished when ${s.text.replace(/^\S+\s+\S+\s+/, '')}` });

  // Contact details and payment account
  for (const s of findAll(req, /(?:\+91[\s-]?)?\b[6-9]\d{9}\b|\b[\w.+-]+@[\w-]+\.[\w.]+\b/))
    add(s, { kind: 'contact', label: 'Enquiries go to the number or email given' });
  for (const s of findAll(req, /\b(?:razorpay|paytm|phonepe|stripe|instamojo|cashfree|upi id)\b/i))
    add(s, { kind: 'payprovider', label: `Payments through ${s.text}` });

  // Vague words that are not already inside a point
  for (const v of VAGUE)
    for (const s of findAll(req, v.re)) {
      if (hits.some(h => inside(s, h))) continue;
      add(s, { kind: 'vague', feature: v.key, label: `“${s.text}” has no clear meaning yet` });
    }

  return hits.sort((a, b) => a.start - b.start).map(h => h.p);
}
