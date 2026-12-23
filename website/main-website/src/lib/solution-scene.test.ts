import { describe, expect, it } from 'vitest';
import { VENUE_KIT_SOLUTION_SLUG, type SolutionItem } from '@duncit/utils';
import { CAFE_SCENE, VENUE_INSIGHTS, offeringClip, offeringPlan, relatedOfferings, scenePins, sceneSpot } from './solution-scene';

const item = (slug: string, overrides: Partial<SolutionItem> = {}): SolutionItem => ({
  title: slug,
  slug,
  summary: '',
  body: '',
  category: 'Venue Smart',
  category_slug: 'venue-smart',
  image_url: '',
  cta_label: '',
  cta_url: '',
  audience: 'VENUE',
  coming_soon: false,
  sort_order: 0,
  ...overrides,
});

describe('scene pictures', () => {
  it('point at the two pictures under public/solutions with their real size', () => {
    expect(CAFE_SCENE).toEqual({ src: '/solutions/cafe-scene.webp', width: 1600, height: 900 });
    expect(VENUE_INSIGHTS).toEqual({ src: '/solutions/venue-insights.webp', width: 1600, height: 900 });
  });
});

describe('scenePins', () => {
  it('numbers only the offerings the picture shows, in the order the portal lists them', () => {
    const pins = scenePins([item('table-qr-ordering'), item('host-pass'), item('cafe-pos-billing')]);
    expect(pins.map((pin) => [pin.number, pin.slug])).toEqual([
      [1, 'table-qr-ordering'],
      [2, 'cafe-pos-billing'],
    ]);
    expect(pins[1]).toMatchObject({ x: 15, y: 62, item: { slug: 'cafe-pos-billing' } });
  });

  it('keeps every pin inside the picture', () => {
    const slugs = ['ai-footfall-counting', 'cafe-pos-billing', 'ai-table-monitoring', 'table-qr-ordering', 'kitchen-orders-tickets', 'ip-cameras-recorders'];
    const pins = scenePins(slugs.map((slug) => item(slug)));
    expect(pins).toHaveLength(6);
    for (const pin of pins) {
      expect(pin.x).toBeGreaterThan(0);
      expect(pin.x).toBeLessThan(100);
      expect(pin.y).toBeGreaterThan(0);
      expect(pin.y).toBeLessThan(100);
    }
  });

  it('has no pins when the portal publishes none of the scene offerings', () => {
    expect(scenePins([])).toEqual([]);
  });
});

describe('sceneSpot', () => {
  it('gives where an offering sits in the café picture', () => {
    expect(sceneSpot('table-qr-ordering')).toEqual({ slug: 'table-qr-ordering', x: 76, y: 76 });
  });

  it('is null for an offering the picture does not show', () => {
    expect(sceneSpot('phone-cameras')).toBeNull();
  });
});

describe('offeringPlan', () => {
  it('names the cheapest plan of the plans-table row that sells the offering', () => {
    expect(offeringPlan('table-qr-ordering')).toBe('BASIC');
    expect(offeringPlan('cafe-pos-billing')).toBe('SMART');
    expect(offeringPlan('kitchen-orders-tickets')).toBe('SMART');
    expect(offeringPlan('ai-footfall-counting')).toBe('AI_SMART_PLUS');
    expect(offeringPlan('phone-cameras')).toBe('AI_SMART_PLUS');
  });

  it('is null for an offering no plan sells', () => {
    expect(offeringPlan('host-pass')).toBeNull();
  });
});

describe('offeringClip', () => {
  it('gives the real app recording and its still frame of a Venue Smart offering', () => {
    expect(offeringClip('ai-table-monitoring')).toEqual({
      video: '/solutions/video/ai-table-monitoring.mp4',
      poster: '/solutions/video/ai-table-monitoring.webp',
    });
  });

  it('is null for an offering with no recording, including inherited object keys', () => {
    expect(offeringClip('host-pass')).toBeNull();
    expect(offeringClip('toString')).toBeNull();
  });
});

describe('relatedOfferings', () => {
  const current = item('cafe-pos-billing');

  it('lists the other listable offerings of the same category, at most three', () => {
    const items = [
      current,
      item('table-qr-ordering'),
      item('kitchen-orders-tickets'),
      item('ai-footfall-counting'),
      item('ai-table-monitoring'),
    ];
    expect(relatedOfferings(current, items).map((other) => other.slug)).toEqual(['table-qr-ordering', 'kitchen-orders-tickets', 'ai-footfall-counting']);
    expect(relatedOfferings(current, items, 1)).toHaveLength(1);
  });

  it('leaves out other categories, unlisted entries and the Venue Kit', () => {
    const items = [
      current,
      item('host-pass', { category_slug: 'hosting', audience: 'HOST' }),
      item('hidden', { audience: null }),
      item(VENUE_KIT_SOLUTION_SLUG),
    ];
    expect(relatedOfferings(current, items)).toEqual([]);
  });
});
