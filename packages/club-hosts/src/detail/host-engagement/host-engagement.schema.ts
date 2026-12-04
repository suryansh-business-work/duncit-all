/**
 * The host-engagement rules live in `@duncit/forms/schemas` so the Partners
 * console, mWeb and the native app refuse the same values with the same
 * sentence; re-exported here under the names this form already uses.
 */
export {
  HOST_ENGAGEMENT_NOTE_MAX as ENGAGEMENT_NOTE_MAX,
  makeHostEngagementSchema as buildEngagementSchema,
  engagementOptions,
} from '@duncit/forms/schemas';
