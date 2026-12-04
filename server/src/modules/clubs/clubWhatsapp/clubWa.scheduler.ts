import { startClusterJob } from '@utils/clusterJob';
import { TICK_MS } from './clubWa.constants';
import { runClubWaTick } from './clubWa.dispatch';

/** Club WhatsApp dispatch: on the scheduler leader only, every 30 s. It only drains events; it never makes one. */
export const startClubWaDispatcher = (): (() => void) =>
  startClusterJob({ component: 'club-whatsapp', operation: 'dispatch', firstDelayMs: TICK_MS, intervalMs: TICK_MS, run: runClubWaTick });
