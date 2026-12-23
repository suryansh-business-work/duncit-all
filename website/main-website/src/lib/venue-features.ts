/**
 * The pictures on /solutions/plans and /solutions/features: real screens of the
 * Venue Studio, the counter and the guest menu, filled with a demo cafe, kept
 * under public/venue-plans. Which features there are is VENUE_PLAN_GROUPS in
 * @duncit/utils; this only says what each group looks like.
 */
import type { VenuePlanGroup, VenuePlanGroupKey, VenuePlanKey } from '@duncit/utils';

/** The page that describes every feature, beside the plans and their prices. */
export const VENUE_FEATURES_PATH = '/solutions/features';

export type PlanShotKey = VenuePlanGroupKey | 'kitchen';

export interface PlanShot {
  key: PlanShotKey;
  src: string;
  /** The words a screen reader gets for it. */
  altKey: string;
  /** The line under it: the feature or group it shows, in the words the pricing table uses. */
  captionKey: string;
}

/** Every screen is saved at this size, so the page keeps its place while one loads. */
export const PLAN_SHOT_SIZE = { width: 1280, height: 960 } as const;
export const PLAN_THUMB_SIZE = { width: 640, height: 400 } as const;

const shot = (key: PlanShotKey, captionKey: string): PlanShot => ({
  key,
  src: `/venue-plans/${key}.webp`,
  altKey: `venuePlans.shots.${key}`,
  captionKey: `venuePlans.${captionKey}`,
});

const SHOTS: Readonly<Record<PlanShotKey, PlanShot>> = {
  studio: shot('studio', 'groups.studio'),
  food: shot('food', 'groups.food'),
  tables: shot('tables', 'features.tables.title'),
  counter: shot('counter', 'features.pos.title'),
  kitchen: shot('kitchen', 'features.kitchenOrders.title'),
  kit: shot('kit', 'features.tableLabels.title'),
  cameras: shot('cameras', 'features.footfall.title'),
  reviews: shot('reviews', 'features.reviewQr.title'),
  // A frame of the Learning "Connect the Partners MCP to Claude or ChatGPT" (PAR-006), at 1:25.
  ai: shot('ai', 'features.mcp.title'),
};

/** What a feature group looks like. The counter's group also has the kitchen's screen. */
export const planGroupShots = (group: VenuePlanGroupKey): PlanShot[] =>
  group === 'counter' ? [SHOTS.counter, SHOTS.kitchen] : [SHOTS[group]];

/** The three screens shown large on the plans page: the guest's, the counter's and the kitchen's. */
export const PLAN_SHOWCASE: readonly PlanShot[] = [SHOTS.food, SHOTS.counter, SHOTS.kitchen];

/** The small picture on a plan's card, of what that plan adds. */
export const planThumb = (plan: VenuePlanKey): string => `/venue-plans/plan-${plan.toLowerCase().replaceAll('_', '-')}.webp`;

/** The cheapest plan a whole group comes with. Every row of a group is sold by one plan (venue-features.test.ts holds it to that). */
export const planOfGroup = (group: Readonly<VenuePlanGroup>): VenuePlanKey => group.features[0].from;

/**
 * The picture of each Venue Smart offering on /solutions, until the Website
 * portal gives it one of its own: a picture for the feature, saved under
 * public/solutions/<slug>.webp (server: venueSmartSolutions.ts has the slugs).
 * Six are crops of two Duncit venue illustrations (the AI people detection in a
 * café, and the Venue insights screen); the kitchen one is the Wikimedia Commons
 * CC0 photo "Restaurant Kitchen expo station.jpg", which needs no credit.
 */
const SOLUTION_PICTURE_SLUGS = [
  'cafe-pos-billing',
  'table-qr-ordering',
  'kitchen-orders-tickets',
  'ai-footfall-counting',
  'ai-table-monitoring',
  'phone-cameras',
  'ip-cameras-recorders',
] as const;

export const VENUE_SMART_SOLUTION_PICTURES: Readonly<Record<string, string>> = Object.fromEntries(
  SOLUTION_PICTURE_SLUGS.map((slug) => [slug, `/solutions/${slug}.webp`])
);

/** The offering with its own picture when the Website portal has set one, else the photo for its feature (none when it has neither). */
export const withSolutionPicture = <T extends { slug: string; image_url: string }>(item: T): T => {
  if (item.image_url || !Object.hasOwn(VENUE_SMART_SOLUTION_PICTURES, item.slug)) return item;
  return { ...item, image_url: VENUE_SMART_SOLUTION_PICTURES[item.slug] };
};
