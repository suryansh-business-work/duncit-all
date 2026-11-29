import { describe, expect, it } from 'vitest';
import { PODFORM_INCLUDED_KEY, podFormIncludedKey } from '../../src/slots/offerQueries';

describe('podFormIncludedKey', () => {
  it('names every row venueQuoteLines puts under "Already in the total" with the form’s own copy', () => {
    expect(podFormIncludedKey('taxes-included', 'mweb.createPod.quote.taxesIncluded')).toBe('podForm.offer.taxesIncluded');
    expect(podFormIncludedKey('duncit-fee-included', 'mweb.createPod.quote.duncitFeeIncluded')).toBe(
      'podForm.offer.duncitFeeIncluded',
    );
    expect(podFormIncludedKey('venue-receives', 'mweb.createPod.quote.venueReceives')).toBe(
      'availability.offers.ask.venueReceives',
    );
    expect(Object.keys(PODFORM_INCLUDED_KEY)).toEqual(['taxes-included', 'duncit-fee-included', 'venue-receives']);
  });

  it('keeps the key a row came with when the form has no copy of its own for it', () => {
    expect(podFormIncludedKey('rental-included', 'mweb.createPod.quote.rentalIncluded')).toBe(
      'mweb.createPod.quote.rentalIncluded',
    );
  });
});
