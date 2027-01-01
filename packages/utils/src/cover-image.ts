/**
 * What a cover-image picker searches for, and how many it may take.
 *
 * Framework-free on purpose: mWeb renders this with MUI and the native app with
 * Tamagui, and rule 27 says the two must behave identically. The UI is allowed
 * to differ; the search term and the cap are not, so they live here and both
 * surfaces import them (rule 40).
 */

/** Most images one cover picker may return in a single visit. */
export const MAX_COVER_IMAGES = 5;

/**
 * The Upload Settings crop preset a pod cover is cut to (1920×1080).
 *
 * Every surface draws the cover with object-fit: cover in its own frame: feed
 * cards are about 2:1, club rails 1.6:1, the detail hero 1.28:1, the website
 * rail 4:3 and link previews 1.91:1. 16:9 sits in the middle of that range, so
 * each frame trims the least and the subject stays in view everywhere.
 */
export const POD_COVER_CROP_KEY = 'RATIO_16_9';

/** The shape of every box a pod's photo is shown in — the shape it is cropped to. */
export const POD_COVER_RATIO = 16 / 9;

/** The tallest the pod page's photo header grows on a tablet, fold or desktop. */
export const POD_HERO_MAX_HEIGHT = 480;

/** How tall a pod photo box of this width is, optionally capped. */
export function podCoverHeight(width: number, max = Number.POSITIVE_INFINITY): number {
  return Math.min(max, Math.round(width / POD_COVER_RATIO));
}

/**
 * A pod is a group activity, and its cover is a wide banner. A raw
 * sub-category ("Badminton") returns close-up equipment shots; adding the
 * people terms returns the rooms full of people that actually read as a pod.
 */
const GROUP_TERMS = 'group of people';

/**
 * The Pexels query for a pod cover, from the sub-category the host already
 * picked in the form.
 *
 * Returns '' when nothing is selected — the server answers a blank query with
 * Pexels' curated feed, which is a better empty state than no results.
 */
export function coverSearchTerm(subCategoryName?: string | null): string {
  const name = (subCategoryName ?? '').trim();
  if (!name) return '';
  return `${name} ${GROUP_TERMS}`;
}

/** The three names denormalised onto a host's onboarded category. */
export interface CoverCategoryNames {
  super_category_name?: string | null;
  category_name?: string | null;
  sub_category_name?: string | null;
}

/**
 * The most specific category name available, for seeding the cover search.
 *
 * These names are denormalised onto the host record, and a host onboarded
 * before a given level existed (or through a path that never filled it) can
 * have `sub_category_name` blank. Reading only that field turned into a blank
 * Pexels box with no hint of why, so this walks outward — sub-category, then
 * category, then super-category — and returns '' only when the host genuinely
 * has no named category at all.
 */
export function coverCategoryName(category?: CoverCategoryNames | null): string {
  const candidates = [
    category?.sub_category_name,
    category?.category_name,
    category?.super_category_name,
  ];
  return candidates.map((name) => (name ?? '').trim()).find((name) => name.length > 0) ?? '';
}

/**
 * How many more the picker may take, given what the field already holds.
 * Never negative, so a field that somehow went over the cap still opens.
 */
export function coverSlotsLeft(alreadyChosen: number, max = MAX_COVER_IMAGES): number {
  const used = Math.max(0, Math.floor(Number(alreadyChosen) || 0));
  return Math.max(0, max - used);
}

/**
 * How many one OPEN of the picker may return, for a field that is not a cover.
 *
 * The five is a batch size, not a lifetime limit. The same media field also
 * collects a host's edit-time media and the photos they post after the pod
 * happened, and neither of those was ever capped — capping them because the
 * cover is capped would quietly take a feature away. `totalMax` is what turns
 * the batch into a real ceiling, and only the cover field passes it.
 */
export function pickerBatchSize(alreadyChosen: number, totalMax?: number | null): number {
  if (totalMax == null) return MAX_COVER_IMAGES;
  return Math.min(MAX_COVER_IMAGES, coverSlotsLeft(alreadyChosen, totalMax));
}

/**
 * Add a URL to a selection, refusing duplicates and anything past the cap.
 * Returns the SAME array when nothing changed, so React skips the re-render.
 */
export function addToSelection(current: readonly string[], url: string, max: number): string[] {
  if (!url || current.includes(url) || current.length >= max) return current as string[];
  return [...current, url];
}
