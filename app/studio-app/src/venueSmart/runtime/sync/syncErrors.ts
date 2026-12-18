import {
  VENUE_DEVICE_FORBIDDEN,
  VENUE_DEVICE_SESSION_ENDED,
  VENUE_PLAN_REQUIRED,
} from '@duncit/utils';

import { ApiError, errorCode } from '@/utils/errors';

/** The server's codes a camera phone acts on (venueCamera.constants.ts and the device actor). */
export const VENUE_CAMERA_LEASE_HELD = 'VENUE_CAMERA_LEASE_HELD';
export const VENUE_CAMERA_PAUSED = 'VENUE_CAMERA_PAUSED';
export const FEATURE_DISABLED = 'FEATURE_DISABLED';

/**
 * Why a call from the camera phone failed, as the counting screen reacts:
 * - `offline`: no answer at all — keep counting, keep the queue, try later;
 * - `leaseLost`: another phone counts this camera now;
 * - `paused`: the venue paused this camera;
 * - `signedOut`: this phone was removed or its session ended — pair again;
 * - `off`: the feature was switched off, or the venue's plan does not have it;
 * - `refused`: the server checked this entry and will never take it — drop it;
 * - `failed`: anything else (a server hiccup) — keep the queue, try later.
 */
export type SyncProblem =
  'offline' | 'leaseLost' | 'paused' | 'signedOut' | 'off' | 'refused' | 'failed';

const BY_CODE: Readonly<Record<string, SyncProblem>> = {
  [VENUE_CAMERA_LEASE_HELD]: 'leaseLost',
  [VENUE_CAMERA_PAUSED]: 'paused',
  [VENUE_DEVICE_SESSION_ENDED]: 'signedOut',
  [VENUE_DEVICE_FORBIDDEN]: 'signedOut',
  [FEATURE_DISABLED]: 'off',
  [VENUE_PLAN_REQUIRED]: 'off',
  BAD_USER_INPUT: 'refused',
  NOT_FOUND: 'refused',
};

export function syncProblemOf(error: unknown): SyncProblem {
  const code = errorCode(error);
  if (code !== null && BY_CODE[code]) return BY_CODE[code];
  // The request never got an answer: the client sets no HTTP status then.
  if (error instanceof ApiError && error.status === undefined) return 'offline';
  return 'failed';
}

/** True for a problem that stops counting on this phone until someone acts. */
export const stopsCounting = (problem: SyncProblem): boolean =>
  problem === 'leaseLost' || problem === 'paused' || problem === 'signedOut' || problem === 'off';
