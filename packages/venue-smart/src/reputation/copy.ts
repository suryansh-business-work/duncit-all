import { createBundleTranslation, VENUE_FEEDBACK_BUNDLE, VENUE_REPUTATION_BUNDLE } from '@duncit/app-settings';

/**
 * The words of the owner's Reviews & ratings page. Server copy wins
 * (server-first localization); these bundles answer only the keys the server
 * has not sent yet: venueReputation, and venueFeedback for the guests' quick
 * notes (tags) the owner reads back.
 */
export const useReputationCopy = createBundleTranslation({ ...VENUE_REPUTATION_BUNDLE, ...VENUE_FEEDBACK_BUNDLE });

export type ReputationT = ReturnType<typeof useReputationCopy>['t'];
