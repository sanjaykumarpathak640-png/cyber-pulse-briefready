import type { DecisionKey } from './types';

export type ProjectType = 'website' | 'logo' | 'video' | 'app';

export interface PackDecision { key: string; label: string; evidence: RegExp; question: string }
export interface Pack {
  id: ProjectType;
  label: string;
  detect: RegExp;
  /** Website decisions that do not apply to this type. */
  drop: DecisionKey[];
  add: PackDecision[];
  /** Deliverables and the decisions each one waits on. */
  deliverables: [string, string[]][] | null;
}

const COLOURS = /\b(?:colou?rs?|red|blue|green|black|white|gold(?:en)?|maroon|pink|orange|yellow|purple)\b/i;

export const PACKS: Pack[] = [
  { id: 'website', label: 'Website', detect: /\b(?:website|web ?site|landing page|online store|web app|home ?page|pages)\b|\b\d+\s*pages?\b/gi, drop: [], add: [], deliverables: null },
  { id: 'logo', label: 'Logo and branding', detect: /\b(?:logo|branding|brand identity|visiting cards?|business cards?|letterhead)\b/gi,
    drop: ['pagelist', 'text', 'photos', 'contact', 'payment', 'domain', 'features'],
    add: [
      { key: 'concepts', label: 'Number of concepts', evidence: /\b(?:\d+|one|two|three|four|five)\s+(?:options?|concepts?|designs?|variations?)\b/i, question: 'How many logo concepts would you like to see first?' },
      { key: 'formats', label: 'File formats', evidence: /\b(?:png|svg|jpe?g|pdf|eps|vector|ai files?)\b/i, question: 'Which file formats do you need, for example PNG, SVG or PDF?' },
      { key: 'usage', label: 'Where it will be used', evidence: /\b(?:signboard|board|instagram|packaging|visiting cards?|business cards?|print|social media|t-?shirts?|letterhead)\b/i, question: 'Where will the logo be used: signboard, social media, packaging or print?' },
      { key: 'colours', label: 'Brand colours', evidence: COLOURS, question: 'Do you already have brand colours, or should we suggest some?' },
      { key: 'rights', label: 'Ownership of final files', evidence: /\b(?:copyright|ownership|rights|source files?|editable files?)\b/i, question: 'Do you need full ownership and the editable source files?' },
    ],
    deliverables: [['Logo concepts', ['concepts', 'style', 'deadline']], ['Final logo files', ['formats', 'rights', 'deadline']], ['Brand colours', ['colours']], ['Usage mock-ups', ['usage']]] },
  { id: 'video', label: 'Video editing', detect: /\b(?:video|videos|reels?|shorts|vlog|edit(?:ing|ed)?|footage|clips|youtube)\b/gi,
    drop: ['pagelist', 'text', 'photos', 'contact', 'payment', 'domain', 'features'],
    add: [
      { key: 'count', label: 'Number of videos', evidence: /\b(?:\d+|one|two|three|four|five|ten)\s+(?:videos?|reels?|shorts|episodes?)\b/i, question: 'How many videos do you need, and how often?' },
      { key: 'length', label: 'Length', evidence: /\b\d+\s*(?:-\s*\d+\s*)?(?:sec(?:ond)?s?|min(?:ute)?s?)\b/i, question: 'How long should each video be?' },
      { key: 'footage', label: 'Who supplies footage', evidence: /\b(?:footage|clips?|raw (?:files?|videos?)|we (?:will )?shoot|i will (?:send|share) the (?:videos?|clips?))\b/i, question: 'Will you send the raw footage, or should we shoot it?' },
      { key: 'platform', label: 'Platform and format', evidence: /\b(?:instagram|youtube|reels?|shorts|facebook|linkedin|vertical|9:16|16:9)\b/i, question: 'Where will it be posted (Instagram, YouTube…) and in which shape: vertical or wide?' },
      { key: 'music', label: 'Music, voice and captions', evidence: /\b(?:music|songs?|bgm|voice ?over|subtitles?|captions?)\b/i, question: 'Do you need music, a voice-over or captions?' },
    ],
    deliverables: [['Edited videos', ['count', 'length', 'footage', 'deadline']], ['Platform versions', ['platform']], ['Music and captions', ['music']], ['Look and style', ['style']]] },
  { id: 'app', label: 'Mobile app', detect: /\b(?:app|android|ios|iphone|play ?store|app ?store|mobile application)\b/gi,
    drop: ['pagelist', 'domain', 'photos'],
    add: [
      { key: 'platforms', label: 'Platforms', evidence: /\b(?:android|ios|iphone|both platforms|play ?store|app ?store)\b/i, question: 'Should the app work on Android, iPhone or both?' },
      { key: 'accounts', label: 'User accounts', evidence: /\b(?:login|log in|sign ?up|accounts?|otp)\b/i, question: 'Do users need to sign up or log in? With phone OTP or email?' },
      { key: 'admin', label: 'Admin panel', evidence: /\b(?:admin|dashboard|panel)\b/i, question: 'Do you need an admin panel to manage users and content?' },
      { key: 'store', label: 'Store release', evidence: /\b(?:publish|developer account|play ?store|app ?store|release)\b/i, question: 'Who will own the Play Store or App Store developer account and publish the app?' },
    ],
    deliverables: [['App screens', ['platforms', 'features', 'style', 'deadline']], ['Sign-up and login', ['accounts']], ['Admin panel', ['admin']], ['Store release', ['store', 'deadline']]] },
];

export function packOf(id: ProjectType): Pack { return PACKS.find(p => p.id === id)!; }

/** Picks the type with the most matching words; a tie goes to website. */
export function detectType(request: string): ProjectType {
  let best: ProjectType = 'website', score = 0;
  for (const p of PACKS) {
    const n = (request.match(p.detect) ?? []).length;
    if (n > score) { best = p.id; score = n; }
  }
  return best;
}
