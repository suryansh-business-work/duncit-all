import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import { VenueCameraStatus } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';

import { RuntimeClaimCounterDocument } from '../queries';
import { releaseCounter, reportCameraStatus } from '../sync/cameraStatus';
import { stopsCounting, syncProblemOf, type SyncProblem } from '../sync/syncErrors';
import { leaseStateOf, MIN_RENEW_MS, renewDelay, type LeaseState } from './lease';

interface ClaimStep {
  state: LeaseState;
  /** When to claim again (renew, or retry after no answer); null to stop. */
  delay: number | null;
}

/** One claim (or renewal) of the counter and what follows from its answer. */
async function claimOnce(id: string, token: string): Promise<ClaimStep> {
  try {
    const { claimVenueCameraCounter: claimed } = await graphqlRequest(RuntimeClaimCounterDocument, {
      id,
      deviceSession: token,
    });
    const state: LeaseState = claimed.status === VenueCameraStatus.Paused ? 'paused' : 'held';
    return { state, delay: renewDelay(claimed.counter_until, Date.now()) };
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'claimCounter', { code: errorCode(error) });
    const state = leaseStateOf(syncProblemOf(error));
    return { state, delay: state === 'retrying' ? MIN_RENEW_MS : null };
  }
}

const ours = (state: LeaseState): boolean => state === 'held' || state === 'paused';

export interface CounterLease {
  lease: LeaseState;
  /** Claim again from the start ("Try again" after another phone let go). */
  retry: () => void;
  /** A count report found the lease gone (another phone, a pause, the feature off). */
  adopt: (problem: SyncProblem) => void;
}

/**
 * Holds the counter of a camera while `active`: claims it, renews it before
 * it runs out, retries while the server cannot be reached (counting goes on
 * meanwhile), and on stop gives it back and reports the stream offline. A
 * phone that lost the lease to another phone never reports for it.
 */
export function useCounterLease(cameraId: string, token: string, active: boolean): CounterLease {
  const [lease, setLease] = useState<LeaseState>('claiming');
  const [attempt, setAttempt] = useState(0);
  // Whether this phone holds the counter, as far as it knows (read on stop).
  const held = useRef(false);

  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    held.current = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const claim = async () => {
      const step = await claimOnce(cameraId, token);
      if (!live) {
        // The screen closed while the claim was on its way: give it back.
        if (ours(step.state)) void releaseCounter(cameraId, token);
        return;
      }
      if (step.state === 'held' && !held.current)
        void reportCameraStatus(cameraId, token, VenueCameraStatus.Online);
      held.current = ours(step.state) || (held.current && step.state === 'retrying');
      setLease(step.state);
      if (step.delay !== null) timer = setTimeout(() => void claim(), step.delay);
    };

    setLease('claiming');
    void claim();
    return () => {
      live = false;
      clearTimeout(timer);
      if (!held.current) return;
      void releaseCounter(cameraId, token);
      void reportCameraStatus(cameraId, token, VenueCameraStatus.Offline);
    };
  }, [active, cameraId, token, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const adopt = useCallback((problem: SyncProblem) => {
    if (!stopsCounting(problem)) return;
    const next = leaseStateOf(problem);
    held.current = ours(next);
    setLease(next);
  }, []);

  return { lease, retry, adopt };
}
