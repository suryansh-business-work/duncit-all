import { enqueue, startWorker } from '@config/queue';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { ensureBuiltinConnectors } from '../connectors/intel.autoConnect';
import type { SyncMode } from '../connectors/intel.driver';
import { IntelConnectorModel, type IIntelConnector } from '../connectors/intelConnector.model';
import { indexMedia } from '../media/intelMedia.indexing';
import { intelSettingsService } from '../settings/intelSettings.service';
import { isFullDue } from './intelSync.schedule';
import { activeRunId, createRun, recoverInterrupted, runSync } from './intelSync.service';
import type { SyncTrigger } from './intelSyncRun.model';

/**
 * The Intel sync queue (BullMQ, `intel-sync`). Connector syncs and file
 * indexing go through it so a burst of uploads or a big repository never
 * blocks a request; retries come from the queue's own backoff. Without the
 * queue Redis (local dev, an outage) the work runs in the background of this
 * process instead — never lost, never silently skipped.
 *
 * The reconciliation job re-syncs every enabled connector whose last sync is
 * older than the configured interval (incremental), and does a full sync once
 * a day so deletions upstream are caught. It also ends and repeats a sync whose
 * server went away.
 */

const QUEUE = 'intel-sync';
type Job = { kind: 'sync'; runId: string } | { kind: 'media'; mediaId: string };

async function processJob(job: Job): Promise<void> {
  if (job.kind === 'sync') await runSync(job.runId);
  else await indexMedia(job.mediaId);
}

function dispatch(job: Job): void {
  enqueue<Job>(QUEUE, [{ name: job.kind, data: job }])
    .then((queued) => {
      if (!queued) return processJob(job);
      return undefined;
    })
    .catch((error) => logs.server.error('intel', 'queue.dispatch', { error, job: job.kind }));
}

export function scheduleMediaIndex(mediaId: string): void {
  dispatch({ kind: 'media', mediaId });
}

/** Triggers whose work a run that is already under way does not cover: settings or the index changed, or everything must be read. */
const ALWAYS_QUEUED: ReadonlySet<SyncTrigger> = new Set<SyncTrigger>(['CREATE', 'UPDATE', 'REBUILD']);

/** Queues one sync. Pressing Sync twice, or the schedule meeting a sync under way, answers the run that is already there. */
export async function scheduleSync(connector: Pick<IIntelConnector, '_id' | 'name' | 'kind'>, mode: SyncMode, trigger: SyncTrigger, startedBy = ''): Promise<string> {
  const active = ALWAYS_QUEUED.has(trigger) ? null : await activeRunId(String(connector._id));
  if (active) return active;
  const runId = await createRun(connector, mode, trigger, startedBy);
  dispatch({ kind: 'sync', runId });
  return runId;
}

export async function reconcile(now = Date.now()): Promise<number> {
  // Runs 2 minutes after boot, so the built-in sources are connected even before anyone opens Intel.
  await ensureBuiltinConnectors();
  const interrupted = await recoverInterrupted(now);
  const settings = await intelSettingsService.get();
  if (settings.sync.paused || !settings.general.auto_sync) return 0;
  const due = new Date(now - settings.sync.interval_minutes * 60_000);
  const connectors = await IntelConnectorModel.find({ enabled: true, sync_paused: false, $or: [{ last_sync_at: null }, { last_sync_at: { $lt: due } }, { _id: { $in: interrupted } }] }).lean();
  await inSequence(connectors, (c) => scheduleSync(c, isFullDue(c, now) ? 'FULL' : 'INCREMENTAL', 'SCHEDULE'));
  return connectors.length;
}

export function startIntelSync(): () => void {
  startWorker<Job>(QUEUE, (job) => processJob(job.data), { globalConcurrency: 2 });
  return startClusterJob({ component: 'intel', operation: 'reconcile', firstDelayMs: 120_000, intervalMs: 5 * 60_000, run: reconcile });
}
