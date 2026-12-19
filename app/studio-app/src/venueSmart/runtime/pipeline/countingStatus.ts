import type { LeaseState } from '../lease/lease';

/**
 * The one word the counting screen shows on top. One at a time, the most
 * pressing first: a problem the staff can fix outranks one they wait out.
 */
export type CountingStatus =
  | 'off'
  | 'signedOut'
  | 'noPermission'
  | 'modelFailed'
  | 'cameraBusy'
  | 'leaseLost'
  | 'paused'
  | 'notSetUp'
  | 'starting'
  | 'counting';

export interface StatusInput {
  lease: LeaseState;
  permission: 'granted' | 'denied' | 'asking';
  model: 'loading' | 'ready' | 'failed';
  /** The camera is used by another app (or was interrupted). */
  cameraBusy: boolean;
  /** It has a door line or table boxes to count with. */
  setUp: boolean;
  /** At least one frame went through the model since counting started. */
  running: boolean;
}

const LEASE_STATUS: Partial<Record<LeaseState, CountingStatus>> = {
  off: 'off',
  signedOut: 'signedOut',
  lost: 'leaseLost',
  paused: 'paused',
};

export function countingStatusOf(input: StatusInput): CountingStatus {
  const lease = LEASE_STATUS[input.lease];
  if (lease === 'off' || lease === 'signedOut') return lease;
  if (input.permission === 'denied') return 'noPermission';
  if (input.cameraBusy) return 'cameraBusy';
  if (!input.setUp) return 'notSetUp';
  if (input.model === 'failed') return 'modelFailed';
  if (lease) return lease;
  return input.running && input.permission === 'granted' && input.model === 'ready'
    ? 'counting'
    : 'starting';
}

/** True for a status "Try again" can fix. */
export const canRetry = (status: CountingStatus): boolean =>
  status === 'cameraBusy' || status === 'leaseLost' || status === 'modelFailed';
