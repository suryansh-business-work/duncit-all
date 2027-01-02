import { describe, expect, it } from 'vitest';

import { LOYALTY_TEASER_COLORS, LOYALTY_TEASER_MS, loyaltyTeaserSlides, smallestGiftAmount, splitAround } from '../src';

describe('smallestGiftAmount', () => {
  it('takes the cheapest preset on sale', () => {
    expect(smallestGiftAmount({ denominations: [1000, 500, 0], min_amount: 100 })).toBe(500);
  });

  it('falls back to the minimum when there are no presets', () => {
    expect(smallestGiftAmount({ denominations: [], min_amount: 100 })).toBe(100);
    expect(smallestGiftAmount({ min_amount: 250 })).toBe(250);
  });

  it('is nothing before the settings answer, or when neither is set', () => {
    expect(smallestGiftAmount(null)).toBeNull();
    expect(smallestGiftAmount({ denominations: null, min_amount: null })).toBeNull();
  });
});

describe('loyaltyTeaserSlides', () => {
  const items = ['duncit-coin', 'gift-cards-buy', 'referral'];

  it('says what a referral earns each side, then what a gift card costs', () => {
    const slides = loyaltyTeaserSlides({ items, coins: 50, giftAmount: '₹500' });
    expect(slides.map((slide) => slide.face)).toEqual(['coins', 'friend', 'gift']);
    expect(slides[0]).toMatchObject({ textKey: 'mweb.sidebar.loyaltyRefer', highlight: '50' });
    expect(slides[2]).toMatchObject({ vars: { amount: '₹500' }, highlight: '₹500' });
  });

  it('leaves out a line whose number is missing or whose row is hidden', () => {
    expect(loyaltyTeaserSlides({ items, coins: 0, giftAmount: null })).toEqual([]);
    expect(loyaltyTeaserSlides({ items: ['duncit-coin'], coins: 50, giftAmount: '₹500' })).toEqual([]);
  });

  it('has colours for every face it can draw', () => {
    const slides = loyaltyTeaserSlides({ items, coins: 50, giftAmount: '₹500' });
    for (const slide of slides) {
      expect(LOYALTY_TEASER_COLORS[slide.face]).toMatchObject({ light: expect.any(String), dark: expect.any(String) });
    }
  });

  it('keeps each line up long enough to read', () => {
    expect(LOYALTY_TEASER_MS).toBeGreaterThanOrEqual(2000);
  });
});

describe('splitAround', () => {
  it('cuts the sentence around the part to colour', () => {
    expect(splitAround('get 50 coins', '50')).toEqual(['get ', '50', ' coins']);
  });

  it('keeps the sentence whole when the part is not in it', () => {
    expect(splitAround('get coins', '50')).toEqual(['get coins', '', '']);
    expect(splitAround('get coins', '')).toEqual(['get coins', '', '']);
  });
});
