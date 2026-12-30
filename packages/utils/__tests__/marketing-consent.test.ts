import { describe, expect, it } from 'vitest';
import { asksForMarketingAnswer, marketingConsentNote, marketingConsentSentence, needsMarketingAnswer, type MarketingConsentState } from '../src';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${options.vars.date}` : key);
const row = (over: Partial<MarketingConsentState> = {}): MarketingConsentState => ({ channel: 'EMAIL', reachable: true, enabled: true, agreed: false, agreed_at: null, ...over });
const note = (over: Partial<MarketingConsentState>) => marketingConsentNote(t, row(over), (iso) => iso.slice(0, 10));

describe('marketing consent', () => {
  it('puts each channel beside its own sentence', () => {
    expect((['EMAIL', 'WHATSAPP', 'PUSH'] as const).map((channel) => marketingConsentSentence(t, channel))).toEqual([
      'privacy.marketing.email',
      'privacy.marketing.whatsapp',
      'privacy.marketing.push',
    ]);
  });

  it('asks only somebody reachable whose channel is on without a yes', () => {
    expect(needsMarketingAnswer(row())).toBe(true);
    expect(needsMarketingAnswer(row({ agreed: true }))).toBe(false);
    expect(needsMarketingAnswer(row({ enabled: false }))).toBe(false);
    expect(needsMarketingAnswer(row({ reachable: false }))).toBe(false);
  });

  it('asks while any one channel is unanswered, and not before the rows arrive', () => {
    expect(asksForMarketingAnswer([row({ agreed: true }), row({ channel: 'PUSH' })])).toBe(true);
    expect(asksForMarketingAnswer([row({ agreed: true }), row({ channel: 'PUSH', enabled: false })])).toBe(false);
    expect(asksForMarketingAnswer([])).toBe(false);
    expect(asksForMarketingAnswer(undefined)).toBe(false);
    expect(asksForMarketingAnswer(null)).toBe(false);
  });

  it('never words an unasked channel as a yes', () => {
    expect(note({})).toBe('privacy.marketing.notAsked');
    expect(note({ agreed: true, agreed_at: '2026-12-27T10:00:00Z' })).toBe('privacy.marketing.agreedOn:2026-12-27');
    expect(note({ enabled: false })).toBe('');
    expect(note({ agreed: true })).toBe('');
  });

  it('says what is missing when there is nowhere to write to', () => {
    expect(note({ reachable: false })).toBe('privacy.marketing.noEmail');
    expect(note({ reachable: false, channel: 'WHATSAPP' })).toBe('privacy.marketing.noNumber');
  });
});
