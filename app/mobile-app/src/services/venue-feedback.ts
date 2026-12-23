import { logs } from '@duncit/logs';
import {
  toVenueFeedbackInput,
  type VenueFeedbackCategoryKey,
  type VenueFeedbackFormValues,
} from '@duncit/utils';

import {
  VenueFeedbackCategory,
  VenueFeedbackExperience,
  type VenueReviewTarget,
} from '@/generated/graphql/graphql';
import {
  VenueFeedbackRecordClickDocument,
  VenueFeedbackSubmitDocument,
} from '@/graphql/venue-feedback';
import { graphqlRequest } from '@/services/graphql.client';

/** The shared form's category keys, as this app's generated (native) enum. */
const CATEGORY_ENUM: Readonly<Record<VenueFeedbackCategoryKey, VenueFeedbackCategory>> = {
  FOOD_BEVERAGE: VenueFeedbackCategory.FoodBeverage,
  SERVICE: VenueFeedbackCategory.Service,
  CLEANLINESS: VenueFeedbackCategory.Cleanliness,
  AMBIENCE: VenueFeedbackCategory.Ambience,
  VALUE: VenueFeedbackCategory.Value,
  ACCESSIBILITY: VenueFeedbackCategory.Accessibility,
};

/**
 * Gives or edits the signed-in guest's feedback on one visit. The input is the
 * shared `toVenueFeedbackInput` (what mWeb sends too); only its string keys
 * become this app's enums. Rejects with the server's own message.
 */
export async function submitVenueFeedback(
  venueId: string,
  values: VenueFeedbackFormValues,
): Promise<void> {
  const input = toVenueFeedbackInput(venueId, values);
  await graphqlRequest(
    VenueFeedbackSubmitDocument,
    {
      input: {
        ...input,
        experience: VenueFeedbackExperience.Attendance,
        categories: input.categories.map(({ category, rating }) => ({
          category: CATEGORY_ENUM[category],
          rating,
        })),
      },
    },
    { auth: true },
  );
}

/**
 * Counts a press of the Google or the Duncit feedback button. A counter only:
 * a failure is logged and never stands between the guest and where they go.
 */
export async function recordVenueReviewClick(
  venueId: string,
  target: VenueReviewTarget,
  src?: string,
): Promise<void> {
  try {
    await graphqlRequest(VenueFeedbackRecordClickDocument, { venueId, target, src: src ?? null });
  } catch (error) {
    logs.mobileApp.warn('venueFeedback', 'reviewClick', { error, venueId, target });
  }
}
