import type { VenueOwnerAccess } from '@venue/access/useVenueOwnerAccess';

/** Which set of screens the stack shows. */
export type StackGroup = 'auth' | VenueOwnerAccess;

/**
 * Signed out → the member app's sign-in screens; signed in → the venue-owner
 * gate's answer: still checking, couldn't check, no venue, or the studio.
 * Swapping the screen set is React Navigation's documented auth pattern, so a
 * change of answer resets the stack instead of leaving a stale screen on top.
 */
export const stackGroup = (token: string | null, access: VenueOwnerAccess): StackGroup =>
  token ? access : 'auth';
