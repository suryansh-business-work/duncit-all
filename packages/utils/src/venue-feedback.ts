/**
 * A guest's Duncit feedback on a venue, the same in mWeb and the Duncit app.
 * The limits are the server's own (venueReputation/reputation.feedback.ts), so
 * the form refuses exactly what the server would.
 */
export const VENUE_FEEDBACK_LIMITS = {
  commentMax: 1000,
  tagsMax: 8,
  starMin: 1,
  starMax: 5,
} as const;

/** Every category a guest may rate; the server says which apply to a venue. */
export const VENUE_FEEDBACK_CATEGORIES = ['FOOD_BEVERAGE', 'SERVICE', 'CLEANLINESS', 'AMBIENCE', 'VALUE', 'ACCESSIBILITY'] as const;
export type VenueFeedbackCategoryKey = (typeof VENUE_FEEDBACK_CATEGORIES)[number];

/** Quick notes a guest can tick. The key is what is stored; `venueFeedback.tags.<key>` is its label. */
export const VENUE_FEEDBACK_TAGS = ['friendly', 'clean', 'tasty', 'cosy', 'slow', 'noisy', 'crowded', 'pricey'] as const;
export type VenueFeedbackTag = (typeof VENUE_FEEDBACK_TAGS)[number];

/** Feedback is open this many days after the visit (FEEDBACK_WINDOW_DAYS on the server). */
export const VENUE_FEEDBACK_WINDOW_DAYS = 60;

/** The label key of a stored tag, or null for a tag this client does not know (shown as typed). */
export const venueFeedbackTagKey = (tag: string): string | null =>
  (VENUE_FEEDBACK_TAGS as readonly string[]).includes(tag) ? `venueFeedback.tags.${tag}` : null;

export interface VenueFeedbackFormValues {
  experienceId: string;
  overall: number;
  categories: Partial<Record<VenueFeedbackCategoryKey, number>>;
  comment: string;
  tags: string[];
  followUpConsent: boolean;
}

/** What submitVenueFeedback takes, built from the form: unrated categories and an empty comment are left out. */
export function toVenueFeedbackInput(venueId: string, values: VenueFeedbackFormValues) {
  const categories = Object.entries(values.categories)
    .filter((entry): entry is [VenueFeedbackCategoryKey, number] => typeof entry[1] === 'number' && entry[1] > 0)
    .map(([category, rating]) => ({ category, rating }));
  const comment = values.comment.trim();
  return {
    venue_id: venueId,
    experience: 'ATTENDANCE' as const,
    experience_id: values.experienceId,
    overall: values.overall,
    categories,
    ...(comment ? { comment } : {}),
    tags: values.tags,
    follow_up_consent: values.followUpConsent,
  };
}

/** The form's starting values: a fresh one for a visit, or the feedback already given on it. */
export function venueFeedbackDefaults(
  experienceId: string,
  given?: {
    overall: number;
    categories: readonly { category: string; rating: number }[];
    comment: string;
    tags: readonly string[];
    follow_up_consent: boolean;
  } | null,
): VenueFeedbackFormValues {
  if (!given) return { experienceId, overall: 0, categories: {}, comment: '', tags: [], followUpConsent: false };
  const known = new Set<string>(VENUE_FEEDBACK_CATEGORIES);
  const categories = Object.fromEntries(given.categories.filter((row) => known.has(row.category)).map((row) => [row.category, row.rating]));
  return {
    experienceId,
    overall: given.overall,
    categories,
    comment: given.comment,
    tags: [...given.tags],
    followUpConsent: given.follow_up_consent,
  };
}
