export type Area = 'style' | 'deadline' | 'budget' | 'pages' | 'features';

export interface Reading { title: string; changes: string }

export interface Vague {
  key: string;
  re: RegExp;
  area: Area;
  readings: [Reading, Reading];
}

/** Vague words in English and Hinglish, each with two possible meanings. */
export const VAGUE: Vague[] = [
  { key: 'modern', area: 'style', re: /\bmodern\b/i, readings: [
    { title: 'A clean, current look from a ready theme', changes: 'Less design time; mostly choosing a theme and colours.' },
    { title: 'A custom design with motion and new layouts', changes: 'Adds design rounds and approval time.' }] },
  { key: 'simple', area: 'style', re: /\bsimple\b|\bsimple rakhna\b/i, readings: [
    { title: 'A plain look with few colours', changes: 'Changes the design only; features stay the same.' },
    { title: 'Fewer features and a smaller site', changes: 'Changes the scope: fewer pages and features to build.' }] },
  { key: 'clean', area: 'style', re: /\bclean\b/i, readings: [
    { title: 'Lots of white space and little text', changes: 'Needs shorter page text from the client.' },
    { title: 'Short menus and easy navigation', changes: 'Changes how pages are grouped.' }] },
  { key: 'professional', area: 'style', re: /\bprofessional\b/i, readings: [
    { title: 'A formal look in brand colours', changes: 'Needs the logo and brand colours.' },
    { title: 'Polished content: real photos and edited text', changes: 'Needs a photo shoot or copywriting.' }] },
  { key: 'attractive', area: 'style', re: /\b(?:attractive|beautiful|eye[- ]catching|badhiya|accha sa|achha sa|sundar|mast)\b/i, readings: [
    { title: 'Bright colours and big images', changes: 'Needs good-quality photos.' },
    { title: 'A calm, elegant look that suits the brand', changes: 'Needs brand colours and an example site.' }] },
  { key: 'premium', area: 'style', re: /\b(?:premium|luxury|classy)\b/i, readings: [
    { title: 'A luxury look: dark tones and large photos', changes: 'Needs high-quality photos.' },
    { title: 'A high-quality build: fast and custom-made', changes: 'Adds build time and cost.' }] },
  { key: 'asap', area: 'deadline', re: /\b(?:asap|urgent(?:ly)?|quickly|jaldi(?: se)?|turant|as soon as possible|soon)\b/i, readings: [
    { title: 'A fixed date in the next one or two weeks', changes: 'Scope may need cutting to fit the date.' },
    { title: 'Start now and launch when it is ready', changes: 'Scope stays; the launch date stays open.' }] },
  { key: 'cheap', area: 'budget', re: /\b(?:cheap|low budget|budget (?:kam|low) hai|budget kam|kam budget|budget[- ]friendly|affordable)\b/i, readings: [
    { title: 'The lowest price, using a ready template', changes: 'Limits custom design and features.' },
    { title: 'A fixed amount the client has in mind', changes: 'Scope is planned to that amount.' }] },
  { key: 'user-friendly', area: 'features', re: /\b(?:user[- ]friendly|easy to use)\b/i, readings: [
    { title: 'Easy for visitors to find information', changes: 'Changes menus and page layout.' },
    { title: 'Easy for staff to update content themselves', changes: 'Adds an editing panel.' }] },
  { key: 'dynamic', area: 'features', re: /\bdynamic\b/i, readings: [
    { title: 'Content the staff can update', changes: 'Adds an editing panel.' },
    { title: 'Moving elements and animations', changes: 'Adds design and build time.' }] },
  { key: 'some-pages', area: 'pages', re: /\b(?:few|some|kuch|multiple|several) pages?\b/i, readings: [
    { title: 'Three or four basic pages', changes: 'A small site.' },
    { title: 'Whatever pages the builder suggests', changes: 'The builder proposes a page list to approve.' }] },
  { key: 'etc', area: 'features', re: /\b(?:etc\.?|and all|vagera|wagaira|and so on)(?=\s|$|[.,!?])/i, readings: [
    { title: 'The list given is complete', changes: 'Build only what is listed.' },
    { title: 'More items will follow', changes: 'Scope and price may grow.' }] },
];

export function vagueByKey(key: string): Vague | undefined {
  return VAGUE.find(v => v.key === key);
}

/** First vague word inside a piece of text, if any. */
export function vagueIn(text: string): { vague: Vague; word: string } | null {
  for (const v of VAGUE) {
    const m = text.match(v.re);
    if (m) return { vague: v, word: m[0] };
  }
  return null;
}
