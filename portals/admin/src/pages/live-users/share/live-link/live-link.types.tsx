/**
 * A dashboard share link's form: the shared contract (@duncit/forms/schemas),
 * whose limits the server checks again (liveLink.input.ts).
 */
export {
  LIVE_LINK_ACCESS,
  LIVE_LINK_EXPIRY_DAYS,
  liveLinkDefaults,
  makeLiveLinkSchema,
  type LiveLinkAccess,
  type LiveLinkValues,
} from '@duncit/forms/schemas';
