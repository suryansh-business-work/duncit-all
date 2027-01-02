import type { PillTone } from './StatusPill';
import type { PodHistoryItem } from './queries';

/** The colour a booking's state is written in: going, gone, or backed out. */
export function statusTone(status: PodHistoryItem['status'], past: boolean): PillTone {
  if (status !== 'JOINED') return 'warning';
  return past ? 'primary' : 'success';
}
