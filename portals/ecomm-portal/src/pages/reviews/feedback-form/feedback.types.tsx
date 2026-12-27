import { z } from 'zod';
import type { StoreFeedbackSource } from '@duncit/gql-types';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { StoreFeedback } from '../queries';

/** Where a review of the store came from. */
export const SOURCE_KEYS: Record<StoreFeedbackSource, string> = {
  STORE: 'ecommPortal.reviews.sourceStore',
  INSTAGRAM: 'ecommPortal.reviews.sourceInstagram',
  WHATSAPP: 'ecommPortal.reviews.sourceWhatsapp',
  GOOGLE: 'ecommPortal.reviews.sourceGoogle',
  EMAIL: 'ecommPortal.reviews.sourceEmail',
  IN_PERSON: 'ecommPortal.reviews.sourceInPerson',
  SAMPLE: 'ecommPortal.reviews.sourceSample',
};

/** The ones an operator can choose: only a shopper writes a STORE review. */
const { STORE: _store, ...ADDED } = SOURCE_KEYS;
export const ADDED_SOURCE_KEYS = ADDED;
type AddedSource = keyof typeof ADDED_SOURCE_KEYS;
const ADDED_SOURCES = Object.keys(ADDED_SOURCE_KEYS) as [AddedSource, ...AddedSource[]];

/** Mirrors the server's `StoreFeedbackInput`. */
export const makeFeedbackSchema = (t: Translate) => {
  const r = makeRules(t);
  return z.object({
    name: r.requiredText(60),
    rating: z.number().int().min(1, t('ecommPortal.reviews.ratingRequired')).max(5),
    comment: r.requiredText(1000),
    source: z.enum(ADDED_SOURCES),
  });
};

export type FeedbackValues = z.infer<ReturnType<typeof makeFeedbackSchema>>;

export const toFeedbackValues = (item: StoreFeedback | null): FeedbackValues => ({
  name: item?.name ?? '',
  rating: item?.rating ?? 0,
  comment: item?.comment ?? '',
  source: ADDED_SOURCES.find((source) => source === item?.source) ?? 'WHATSAPP',
});
