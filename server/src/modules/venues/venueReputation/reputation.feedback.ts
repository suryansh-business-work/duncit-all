import { z } from 'zod';
import { OBJECT_ID_HEX } from '@utils/regex';

/** What a customer can rate, by kind of venue. The overall rating is always asked. */
export const FEEDBACK_CATEGORIES = ['FOOD_BEVERAGE', 'SERVICE', 'CLEANLINESS', 'AMBIENCE', 'VALUE', 'ACCESSIBILITY'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

const FOOD_VENUE: readonly FeedbackCategory[] = FEEDBACK_CATEGORIES;
const SPACE_VENUE: readonly FeedbackCategory[] = ['SERVICE', 'CLEANLINESS', 'AMBIENCE', 'VALUE', 'ACCESSIBILITY'];

/** Categories shown for a venue; a venue that serves no food is never asked about it. */
export const categoriesFor = (servesFood: boolean): readonly FeedbackCategory[] => (servesFood ? FOOD_VENUE : SPACE_VENUE);

/**
 * What backs the feedback: Duncit must have seen the experience happen. Today
 * that is a pod at the venue the person checked in to. A food order keeps its
 * own one-per-order rating (venueFood), which the Duncit rating also counts.
 */
export const FEEDBACK_EXPERIENCES = ['ATTENDANCE'] as const;
export type FeedbackExperience = (typeof FEEDBACK_EXPERIENCES)[number];

const star = z.number().int().min(1).max(5);

export const feedbackInputSchema = z.object({
  venueId: z.string().regex(OBJECT_ID_HEX),
  experience: z.enum(FEEDBACK_EXPERIENCES),
  experienceId: z.string().regex(OBJECT_ID_HEX),
  overall: star,
  categories: z.partialRecord(z.enum(FEEDBACK_CATEGORIES), star).default({}),
  comment: z.string().trim().max(1000).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(8).default([]),
  /** The customer agrees the venue may contact them about this feedback. */
  followUpConsent: z.boolean().default(false),
});
export type FeedbackInput = z.infer<typeof feedbackInputSchema>;

/**
 * Parses feedback and drops any category the venue does not ask about, so an
 * old or modified client cannot store a rating the venue never offered.
 */
export function parseFeedback(raw: unknown, servesFood: boolean): FeedbackInput {
  const parsed = feedbackInputSchema.parse(raw);
  const allowed = new Set<string>(categoriesFor(servesFood));
  const categories = Object.fromEntries(Object.entries(parsed.categories).filter(([key]) => allowed.has(key)));
  return { ...parsed, categories };
}

/** One feedback per person per real experience: a second submit edits the first. */
export const feedbackDedupeKey = (userId: string, experience: FeedbackExperience, experienceId: string): string =>
  `${userId}:${experience}:${experienceId}`;

/** A rating of 2 or less opens a complaint where the venue has that switched on. */
export const LOW_RATING_THRESHOLD = 2;
export const opensComplaint = (overall: number): boolean => overall <= LOW_RATING_THRESHOLD;
