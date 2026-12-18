import { describe, expect, it } from 'vitest';
import { STRATEGIC_BUNDLE } from '@duncit/i18n';
import type { StrategicPricing, StrategicScoreFactor } from '@duncit/gql-types';
import * as strategic from '../src/strategic-network';
import {
  clusterPins,
  strategicBounds,
  strategicCapacityText,
  strategicContactSourceLabel,
  strategicDistanceText,
  strategicFactorLabel,
  strategicMinutesText,
  strategicPhaseLabel,
  strategicPlaceText,
  strategicPriceLines,
  strategicReasonLabel,
  strategicRouteText,
  strategicScoreParts,
  strategicScoreTone,
  strategicWebUrl,
  strategicWhatsappUrl,
  type StrategicTranslate,
} from '../src/strategic-network';

/** The real English copy, so a key that does not exist fails here instead of showing on a screen. */
const t: StrategicTranslate = (key, options) => {
  const found = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], STRATEGIC_BUNDLE);
  if (typeof found !== 'string') throw new Error(`No copy for ${key}`);
  return Object.entries(options?.vars ?? {}).reduce((text, [name, value]) => text.split(`{{${name}}}`).join(String(value)).split(`{${name}}`).join(String(value)), found);
};

const noPrices: StrategicPricing = { ticket_price: null, per_person_price: null, session_cost: null, hourly_charge: null, minimum_spend: null, budget_max: null };

describe('labels', () => {
  it('has copy for every value the API can send', () => {
    const tables = Object.entries(strategic).filter(([name]) => name.endsWith('_KEY'));
    expect(tables.length).toBeGreaterThan(6);
    for (const [, table] of tables) for (const key of Object.values(table as Record<string, string>)) expect(t(key)).not.toBe('');
  });

  it('gives every status a colour', () => {
    expect(Object.keys(strategic.STRATEGIC_CRM_STATUS_TONE)).toEqual(Object.keys(strategic.STRATEGIC_CRM_STATUS_KEY));
    expect(Object.keys(strategic.STRATEGIC_RESEARCH_STATUS_TONE)).toEqual(Object.keys(strategic.STRATEGIC_RESEARCH_STATUS_KEY));
    expect(Object.keys(strategic.STRATEGIC_ONBOARDING_STATUS_TONE)).toEqual(Object.keys(strategic.STRATEGIC_ONBOARDING_STATUS_KEY));
  });

  it('words a known step, factor, reason and contact source', () => {
    expect(strategicPhaseLabel(t, 'DISCOVER')).toBe(t('strategic.phases.DISCOVER'));
    expect(strategicFactorLabel(t, 'proximity')).toBe(t('strategic.factors.proximity'));
    expect(strategicReasonLabel(t, 'PRICE_FITS')).toBe(t('strategic.reasons.PRICE_FITS'));
    expect(strategicContactSourceLabel(t, 'CRM')).toBe(t('strategic.contact.sources.CRM'));
  });

  it('shows a value it has no words for as it came, even one named like a built-in', () => {
    expect(strategicPhaseLabel(t, 'NEW_STEP')).toBe('NEW_STEP');
    expect(strategicReasonLabel(t, 'toString')).toBe('toString');
  });
});

describe('distances and times', () => {
  it('uses metres under a kilometre and one decimal above it', () => {
    expect(strategicDistanceText(t, 0.35)).toBe('350 m');
    expect(strategicDistanceText(t, 4.234)).toBe('4.2 km');
  });

  it('never rounds 999.6 m to "1000 m"', () => {
    expect(strategicDistanceText(t, 0.9996)).toBe('1 km');
  });

  it('says a distance is approximate when a place is only known to its locality', () => {
    expect(strategicDistanceText(t, 0.4, true)).toBe(t('strategic.units.approxKm', { vars: { km: 0.4 } }));
  });

  it('says not known instead of 0 when nothing was measured', () => {
    expect(strategicDistanceText(t, null)).toBe(t('strategic.notKnown'));
    expect(strategicDistanceText(t, undefined)).toBe(t('strategic.notKnown'));
  });

  it('writes minutes, and hours from sixty', () => {
    expect(strategicMinutesText(t, 0.2)).toBe('1 min');
    expect(strategicMinutesText(t, 18.4)).toBe('18 min');
    expect(strategicMinutesText(t, 59.6)).toBe('1 h 0 min');
    expect(strategicMinutesText(t, 80)).toBe('1 h 20 min');
  });

  it('writes a route as distance and time, and says when there is none', () => {
    expect(strategicRouteText(t, { distance_km: 6.1, minutes: 18 })).toBe('6.1 km, 18 min');
    expect(strategicRouteText(t, null)).toBe(t('strategic.selected.noRoute'));
  });
});

describe('prices, size and place', () => {
  it('lists only the prices somebody stated', () => {
    expect(strategicPriceLines(t, noPrices)).toEqual([]);
    const lines = strategicPriceLines(t, { ...noPrices, ticket_price: 499, minimum_spend: 5000 });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('499');
    expect(lines[1]).toContain('5,000');
  });

  it('keeps a stated price of zero', () => {
    expect(strategicPriceLines(t, { ...noPrices, hourly_charge: 0 })).toHaveLength(1);
  });

  it('words capacity from whichever ends are known', () => {
    expect(strategicCapacityText(t, { min: 10, max: 40 })).toBe(t('strategic.units.peopleRange', { vars: { min: 10, max: 40 } }));
    expect(strategicCapacityText(t, { min: 40, max: 40 })).toBe(t('strategic.units.people', { vars: { count: 40 } }));
    expect(strategicCapacityText(t, { min: null, max: 40 })).toBe(t('strategic.units.peopleUpTo', { vars: { max: 40 } }));
    expect(strategicCapacityText(t, { min: 10, max: null })).toBe(t('strategic.units.peopleFrom', { vars: { min: 10 } }));
    expect(strategicCapacityText(t, { min: null, max: null })).toBe(t('strategic.notKnown'));
  });

  it('writes area and city once each', () => {
    expect(strategicPlaceText({ area: 'Gomti Nagar', city: 'Lucknow' })).toBe('Gomti Nagar, Lucknow');
    expect(strategicPlaceText({ area: 'Lucknow', city: 'Lucknow' })).toBe('Lucknow');
    expect(strategicPlaceText({ area: '', city: '' })).toBe('');
  });
});

describe('scores', () => {
  it('colours by band and leaves an unscored pair neutral', () => {
    expect([100, 70, 69, 45, 44, 0].map((score) => strategicScoreTone(score))).toEqual(['success', 'success', 'warning', 'warning', 'error', 'error']);
    expect(strategicScoreTone(null)).toBe('default');
    expect(strategicScoreTone(undefined)).toBe('default');
  });

  it('keeps unproven factors apart from proven ones that earned nothing', () => {
    const part = (factor: string, verified: boolean, points: number): StrategicScoreFactor => ({ factor, verified, points, max: 20, reason: '', detail: '' });
    const { proven, missing } = strategicScoreParts({ breakdown: [part('category', true, 25), part('events', false, 0), part('pricing', true, 0)] });
    expect(proven.map((row) => row.factor)).toEqual(['category', 'pricing']);
    expect(missing.map((row) => row.factor)).toEqual(['events']);
  });
});

describe('contact links', () => {
  it('adds the Indian code to a ten-digit number only', () => {
    expect(strategicWhatsappUrl('098765 43210')).toBe('https://wa.me/919876543210');
    expect(strategicWhatsappUrl('+971 50 123 4567')).toBe('https://wa.me/971501234567');
    expect(strategicWhatsappUrl('12345')).toBe('');
    expect(strategicWhatsappUrl('')).toBe('');
  });

  it('opens web addresses and nothing else', () => {
    expect(strategicWebUrl('https://example.com')).toBe('https://example.com');
    expect(strategicWebUrl('javascript:alert(1)')).toBe('');
    expect(strategicWebUrl(null)).toBe('');
    expect(strategicWebUrl(undefined)).toBe('');
  });
});

describe('map sums', () => {
  it('joins pins closer than the gap and keeps the first one\'s place', () => {
    const pins = clusterPins(
      [
        { id: 'a', x: 0, y: 0, item: 'A' },
        { id: 'b', x: 10, y: 0, item: 'B' },
        { id: 'c', x: 30, y: 0, item: 'C' },
      ],
      30
    );
    expect(pins).toEqual([
      { key: 'a', x: 0, y: 0, items: ['A', 'B'] },
      { key: 'c', x: 30, y: 0, items: ['C'] },
    ]);
  });

  it('has no box without points', () => {
    expect(strategicBounds([])).toBeNull();
  });

  it('holds every point and the radius circle around the first', () => {
    const centre = { lat: 26.85, lng: 80.95 };
    const alone = strategicBounds([centre]);
    expect(alone).toEqual({ north: 26.85, south: 26.85, east: 80.95, west: 80.95 });
    const box = strategicBounds([centre, { lat: 27.5, lng: 80.9 }], 5);
    expect(box?.north).toBe(27.5);
    expect(box?.south).toBeCloseTo(26.85 - 5 / 111.32, 5);
    // A degree of longitude is shorter than one of latitude here, so the box is wider in degrees.
    expect((box?.east ?? 0) - 80.95).toBeGreaterThan(5 / 111.32);
  });
});
