/**
 * Pods at a host's own venue whose date passed while still waiting on, or
 * rejected by, Duncit's review. Neither was ever on sale, so there is nothing
 * to refund: the pod is closed and its host is told.
 */
import type { Types } from 'mongoose';
import { PodModel, type IPod } from '@modules/pods/pod/pod.model';
import { podAuditService, snapshotPod } from '@modules/pods/podAudit/podAudit.service';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { notifyHostVenueClosed, readerFor } from './hostVenue.notify';

const SWEEP_INTERVAL_MS = 10 * 60_000;
const FIRST_SWEEP_DELAY_MS = 120_000;

interface Overdue {
  _id: Types.ObjectId;
}

const OVERDUE = (now: Date) => ({
  'host_venue.review.status': { $in: ['PENDING', 'REJECTED'] },
  'host_venue.closed_at': null,
  venue_approval_status: { $in: ['PENDING', 'DECLINED'] },
  pod_date_time: { $lte: now },
  deleted_at: null,
});

/** Closes one pod; false when a reviewer or the host moved it first. */
async function closeOne(podDocId: Types.ObjectId, now: Date): Promise<boolean> {
  const pod = await PodModel.findById(podDocId);
  if (!pod?.host_venue) return false;
  const reader = await readerFor(String(pod.pod_hosts_id[0]));
  const waiting = pod.host_venue.review.status === 'PENDING';
  const text = waiting ? reader.t('email.hostVenue.expiredReason') : pod.venue_decline_reason;
  const before = snapshotPod(pod);
  const closed = await PodModel.findOneAndUpdate(
    // The venue just read: a resubmit or a decision in between is left alone.
    { _id: podDocId, ...OVERDUE(now), 'host_venue.review.submitted_at': pod.host_venue.review.submitted_at },
    {
      $set: {
        venue_approval_status: 'DECLINED',
        is_active: false,
        venue_decline_reason: text,
        'host_venue.review.status': 'REJECTED',
        'host_venue.review.reason': text,
        'host_venue.closed_at': now,
      },
    },
    { new: true }
  );
  if (!closed) return false;
  await podAuditService.record({
    pod: closed as IPod,
    action: 'VENUE_DECLINED',
    source: 'SYSTEM',
    before,
    note: 'External venue pod closed: its date passed without an approval',
  });
  await notifyHostVenueClosed({
    podDocId: String(podDocId),
    podTitle: closed.pod_title ?? '',
    reader,
    venueName: closed.host_venue!.name,
  });
  return true;
}

/** One sweep; exported so it can be run on demand. Returns how many it closed. */
export async function runHostVenueExpirySweep(): Promise<number> {
  const now = new Date();
  const due = await PodModel.find(OVERDUE(now)).select('_id').lean<Overdue[]>();
  let closed = 0;
  for (const { _id } of due) {
    try {
      if (await closeOne(_id, now)) closed += 1;
    } catch (error) {
      // One pod's failure never stops the sweep; the next tick retries it.
      logs.server.error('hostVenue', 'closeOverduePod', { error, pod_id: String(_id) });
    }
  }
  return closed;
}

/** Starts the loop and returns its stop function. No-ops under NODE_ENV=test. */
export function startHostVenueExpiryScheduler(): () => void {
  return startClusterJob({
    component: 'host-venue-expiry',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: async () => {
      await runHostVenueExpirySweep();
    },
  });
}
