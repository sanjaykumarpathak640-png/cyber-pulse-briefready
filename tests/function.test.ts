import { describe, expect, it } from 'vitest';
import { mask } from '../netlify/functions/review.mts';

describe('AI route', () => {
  it('hides phone numbers and emails before text leaves the server', () => {
    const out = mask('Call 9876543210 or +91 9123456789, mail rahul@spiceroute.in');
    expect(out).not.toMatch(/\d{10}|@/);
    expect(out).toContain('[phone]');
    expect(out).toContain('[email]');
  });
});
