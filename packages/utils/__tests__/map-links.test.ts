import { describe, expect, it } from 'vitest';

import { mapDirectionsUrl } from '../src';

describe('mapDirectionsUrl', () => {
  it('points Google Maps directions at a pin', () => {
    expect(mapDirectionsUrl('26.85,80.94')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=26.85%2C80.94',
    );
  });

  it('encodes a written address so nothing leaks into another parameter', () => {
    expect(mapDirectionsUrl('12 Park Road & Co, Lucknow')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=12%20Park%20Road%20%26%20Co%2C%20Lucknow',
    );
  });
});
