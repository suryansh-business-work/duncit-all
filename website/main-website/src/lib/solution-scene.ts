/**
 * How /solutions explains Venue Smart in pictures.
 *
 * The café scene (public/solutions/cafe-scene.webp) is one Duncit illustration
 * of a café running on Venue Smart. A numbered pin sits on each thing in it an
 * offering does, at a share of the picture's width and height, so the pins
 * stay on their spot at every screen size. Each offering also has a short
 * recording of the real Venue Studio app with a demo café
 * (public/solutions/video/<slug>.mp4, its still frame <slug>.webp) and the
 * row of the plans table that sells it. Titles and summaries still come from
 * the Website portal; an offering the portal does not publish has no pin.
 */
import { VENUE_KIT_SOLUTION_SLUG, VENUE_PLAN_GROUPS, isListableSolution, type SolutionItem, type VenuePlanKey } from '@duncit/utils';

export const CAFE_SCENE = { src: '/solutions/cafe-scene.webp', width: 1600, height: 900 } as const;
export const VENUE_INSIGHTS = { src: '/solutions/venue-insights.webp', width: 1600, height: 900 } as const;

interface SceneSpot {
  slug: string;
  /** Percent from the left and from the top of the picture. */
  x: number;
  y: number;
}

/** The spot of each offering the picture shows: the door, the counter, the floor, the table, the kitchen, the camera. */
const SCENE_SPOTS: readonly SceneSpot[] = [
  { slug: 'ai-footfall-counting', x: 19, y: 34 },
  { slug: 'cafe-pos-billing', x: 15, y: 62 },
  { slug: 'ai-table-monitoring', x: 47, y: 61 },
  { slug: 'table-qr-ordering', x: 76, y: 76 },
  { slug: 'kitchen-orders-tickets', x: 75, y: 28 },
  { slug: 'ip-cameras-recorders', x: 9, y: 14 },
];

/** Where an offering sits in the café picture, or null for one the picture does not show. */
export const sceneSpot = (slug: string): SceneSpot | null => SCENE_SPOTS.find((spot) => spot.slug === slug) ?? null;

export interface ScenePin extends SceneSpot {
  number: number;
  item: SolutionItem;
}

/** The pins for the offerings the portal publishes, numbered in the portal's order so they match the cards below the picture. */
export function scenePins(items: readonly SolutionItem[]): ScenePin[] {
  return items
    .flatMap((item) => {
      const spot = SCENE_SPOTS.find((candidate) => candidate.slug === item.slug);
      return spot ? [{ ...spot, item }] : [];
    })
    .map((pin, index) => ({ ...pin, number: index + 1 }));
}

/** The plans-table row that sells each offering (`venuePlans.features.<key>`). */
const OFFERING_FEATURES: Readonly<Record<string, string>> = {
  'cafe-pos-billing': 'pos',
  'table-qr-ordering': 'tableQr',
  'kitchen-orders-tickets': 'kitchenOrders',
  'ai-footfall-counting': 'footfall',
  'ai-table-monitoring': 'tableMonitoring',
  'phone-cameras': 'phoneCameras',
  'ip-cameras-recorders': 'networkCameras',
};

const FEATURE_PLANS = new Map(VENUE_PLAN_GROUPS.flatMap((group) => group.features).map((feature) => [feature.key, feature.from]));

/** The cheapest plan an offering comes with, or null for one no plan sells. */
export const offeringPlan = (slug: string): VenuePlanKey | null => FEATURE_PLANS.get(OFFERING_FEATURES[slug] ?? '') ?? null;

export interface OfferingClip {
  video: string;
  poster: string;
}

/** The real app recording for an offering, or null when it has none. */
export const offeringClip = (slug: string): OfferingClip | null =>
  Object.hasOwn(OFFERING_FEATURES, slug) ? { video: `/solutions/video/${slug}.mp4`, poster: `/solutions/video/${slug}.webp` } : null;

/** The other listed offerings of the same category, for "more like this" (never the Venue Kit, which is part of the plans now). */
export const relatedOfferings = (item: SolutionItem, items: readonly SolutionItem[], limit = 3): SolutionItem[] =>
  items
    .filter((other) => isListableSolution(other) && other.slug !== VENUE_KIT_SOLUTION_SLUG)
    .filter((other) => other.category_slug === item.category_slug && other.slug !== item.slug)
    .slice(0, limit);
