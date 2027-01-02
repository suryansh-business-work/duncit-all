import { isFreePod } from './pod-free';
import {
  participationInputFrom,
  podParticipationActions,
  type PodParticipationFields,
} from './pod-participation';

export type PodHistoryStatus = 'JOINED' | 'BACKOUT_IN_PROCESS' | 'BACKED_OUT';

export interface PodHistoryBooking {
  status: PodHistoryStatus;
  participation?: PodParticipationFields | null;
  pod?: { pod_date_time?: string | null; pod_type?: string | null } | null;
}

const STATUS_KEY: Record<PodHistoryStatus, string> = {
  JOINED: 'mweb.podHistory.statusJoined',
  BACKOUT_IN_PROCESS: 'mweb.podHistory.statusBackoutInProcess',
  BACKED_OUT: 'mweb.podHistory.statusBackedOut',
};

/**
 * The translation key of the word a booking wears, on the list and on its own
 * page alike. "Visited" once they were checked in at a pod that has happened —
 * never on the clock alone — and a free pod is left by cancelling the spot.
 */
export function podHistoryStatusKey(booking: PodHistoryBooking): string {
  const { status, participation, pod } = booking;
  const gate = podParticipationActions(
    participationInputFrom(participation, pod?.pod_date_time, pod?.pod_type)
  );
  if (status === 'JOINED' && gate.joinedLabelKind === 'VISITED') return 'mweb.podHistory.statusVisited';
  if (status === 'BACKED_OUT' && isFreePod(pod?.pod_type)) return 'mweb.podHistory.statusSpotCancelled';
  return STATUS_KEY[status];
}
