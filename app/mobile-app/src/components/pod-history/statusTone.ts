import type { PodMembership } from '@/utils/pod-history';

import type { PillTone } from './StatusPill';

/** The colour a booking's state is written in: going, gone, or backed out. */
export function statusTone(status: PodMembership['status'], past: boolean): PillTone {
  if (status !== 'JOINED') return 'warning';
  return past ? 'primary' : 'success';
}
