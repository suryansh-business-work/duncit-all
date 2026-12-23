/** @duncit/venue-smart/reputation — Reviews & ratings: Duncit feedback, Google reviews and replies, review QR codes and complaints. */
export { default as VenueSmartReputation, type VenueSmartReputationProps } from './VenueSmartReputation';
export type { GoogleReturn } from './useGoogleReturn';
export { useReputationCopy, type ReputationT } from './copy';
export {
  DEFAULT_REPUTATION_PERIOD,
  REPUTATION_PERIOD_DAYS,
  reputationWindow,
  showsGoogleNumbers,
  type ReputationPeriod,
} from './reputation.rules';
