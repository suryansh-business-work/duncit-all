import { describe, expect, it } from 'vitest';
import { MWEB_BUNDLE } from '../../i18n/src/bundles/mweb';
import { coinTerms, podOrderingQuick, podOrderingSections } from '../src';

const words = (key: string): string => {
  const found = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], MWEB_BUNDLE);
  if (typeof found !== 'string') throw new Error(`no copy for ${key}`);
  return found;
};

describe('podOrderingSections', () => {
  const sections = podOrderingSections(words);
  const points = (key: string) => sections.find((section) => section.key === key)?.points ?? [];

  it('covers every list, with real copy behind each line', () => {
    expect(sections.map((section) => section.key)).toEqual(['pods', 'clubs', 'map', 'search', 'explore', 'shop', 'ads']);
    for (const section of sections) expect(section.points.length).toBeGreaterThan(0);
  });

  it('puts the strongest reason first, in the order the code sorts by', () => {
    expect(points('pods')[0]).toMatch(/match your city/);
    expect(points('pods')[1]).toMatch(/starts soonest/);
    expect(points('map')[0]).toMatch(/closest/);
    expect(points('map')[1]).toMatch(/starts sooner/);
    expect(points('search')[1]).toMatch(/more followers/);
    expect(points('shop')[1]).toMatch(/A to Z/);
  });

  it('says that ads are marked and do not move pods', () => {
    expect(points('ads').join(' ')).toMatch(/Sponsored/);
  });
});

describe('podOrderingQuick', () => {
  const keys = (list: Parameters<typeof podOrderingQuick>[1]) => podOrderingQuick(words, list).reasons.map((reason) => reason.key);

  it('gives each list its own question and reasons, in the order the code sorts by', () => {
    expect(podOrderingQuick(words, 'pods').title).toBe('Why these pods first?');
    expect(keys('pods')).toEqual(['city', 'soonest', 'ads']);
    expect(podOrderingQuick(words, 'previous').title).toBe('Why these pods first?');
    expect(keys('previous')).toEqual(['city', 'latest']);
    expect(podOrderingQuick(words, 'search').title).toBe('Why these results first?');
    expect(keys('search')).toEqual(['week', 'followers', 'tie']);
    expect(podOrderingQuick(words, 'shop').title).toBe('Why these products first?');
    expect(keys('shop')).toEqual(['match', 'name']);
  });

  it('never calls a past pod upcoming', () => {
    const city = (list: 'pods' | 'previous') => podOrderingQuick(words, list).reasons[0].text;
    expect(city('pods')).toMatch(/upcoming/);
    expect(city('previous')).toMatch(/past/);
  });
});

describe('coinTerms', () => {
  it('shows only what changes the bill at checkout, and every rule on the coin page', () => {
    const checkout = coinTerms(words, 'checkout');
    const page = coinTerms(words, 'coinPage');
    expect(checkout).toHaveLength(2);
    expect(checkout[0]).toMatch(/next whole rupee/);
    expect(page).toHaveLength(5);
    expect(page).toEqual(expect.arrayContaining(checkout));
  });
});
