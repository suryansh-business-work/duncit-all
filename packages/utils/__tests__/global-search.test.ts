import { describe, expect, it } from 'vitest';
import { matchPages, scorePage } from '../src/global-search';

const page = (label: string, extra: Partial<{ section: string; keywords: string[]; path: string }> = {}) => ({ label, path: `/${label.toLowerCase().replace(/\s+/g, '-')}`, ...extra });

describe('scorePage', () => {
  it('scores a name that starts with the word best, then a word of the name, then the name, then the rest', () => {
    expect(scorePage(page('Leads'), 'lea')).toBe(0);
    expect(scorePage(page('Venue Leads'), 'lea')).toBe(1);
    expect(scorePage(page('Subleads'), 'lead')).toBe(2);
    expect(scorePage(page('Overview', { section: 'Leads › Settings' }), 'settings')).toBe(3);
    expect(scorePage(page('Overview', { keywords: ['payout'] }), 'payout')).toBe(3);
    expect(scorePage(page('Overview', { path: '/lead-quality' }), 'quality')).toBe(3);
  });

  it('needs every typed word to fit and adds their scores', () => {
    expect(scorePage(page('Lead Stages', { section: 'Leads › Settings' }), 'lead settings')).toBe(3);
    expect(scorePage(page('Lead Stages'), 'lead zebra')).toBeNull();
  });

  it('matches nothing for a blank query and ignores case', () => {
    expect(scorePage(page('Leads'), '   ')).toBeNull();
    expect(scorePage(page('LEADS'), 'LeAd')).toBe(0);
  });
});

describe('matchPages', () => {
  const pages = [page('Old Cafe'), page('Cafe'), page('Cafe Mocha'), page('Unrelated')];

  it('lists the best matches first, keeps menu order for equal scores and cuts to the limit', () => {
    expect(matchPages(pages, 'cafe', 10).map((p) => p.label)).toEqual(['Cafe', 'Cafe Mocha', 'Old Cafe']);
    expect(matchPages(pages, 'cafe', 2).map((p) => p.label)).toEqual(['Cafe', 'Cafe Mocha']);
  });

  it('returns nothing when nothing fits', () => {
    expect(matchPages(pages, 'zzz', 5)).toEqual([]);
  });
});
