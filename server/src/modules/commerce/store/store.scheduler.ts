import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { storeAdminCatalogService } from './store.admin.catalog.service';
import { storeAutoshipService } from './store.autoship.service';
import { storeOrderService } from './store.order.service';

/**
 * The pet store's background sweep, every half hour: finish the cancellations
 * and settlements a restart cut off half way, email the people who
 * asked to be told when a sold-out product came back (stock moves through many
 * doors — the products portal, a cancellation, a return — so a sweep is the one
 * place that never misses one), email the buyers whose next automatic order is
 * near, then book or remind every Autoship cycle due.
 */
const INTERVAL_MS = 30 * 60 * 1000;
const FIRST_RUN_DELAY_MS = 2 * 60 * 1000;

/** Every part runs every tick: a failed back-in-stock or notice pass must not
 * hold up the Autoship cycles, so each catches its own failure. */
async function tick() {
  try {
    const settled = await storeOrderService.resumeSettlements();
    if (settled > 0) logs.server.info('store', 'resumeSettlements', { settled });
  } catch (error) {
    logs.server.error('store', 'resumeSettlements', { error, msg: 'order settlement sweep failed' });
  }
  try {
    const sent = await storeAdminCatalogService.sendBackInStock();
    if (sent > 0) logs.server.info('store', 'backInStock', { sent });
  } catch (error) {
    logs.server.error('store', 'backInStock', { error, msg: 'back-in-stock sweep failed' });
  }
  try {
    const reminded = await storeAutoshipService.remindUpcoming();
    if (reminded > 0) logs.server.info('store', 'autoshipUpcoming', { reminded });
  } catch (error) {
    logs.server.error('store', 'autoshipUpcoming', { error, msg: 'upcoming-order notice sweep failed' });
  }
  const cycles = await storeAutoshipService.runDue();
  if (cycles > 0) logs.server.info('store', 'autoship', { cycles });
}

/** Start the sweep. No-ops under NODE_ENV=test. */
export function startStoreScheduler(): void {
  startClusterJob({
    component: 'store',
    operation: 'autoship',
    firstDelayMs: FIRST_RUN_DELAY_MS,
    intervalMs: INTERVAL_MS,
    run: tick,
  });
}
