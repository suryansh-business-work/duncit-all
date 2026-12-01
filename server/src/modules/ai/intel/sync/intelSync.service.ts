import { logs } from '@observability/log';
import { writeAudit } from '../audit/intelAudit.service';
import { connectorEntry } from '../connectors/intel.connectorEntry';
import { scopeOf, type SyncContext, type SyncMode } from '../connectors/intel.driver';
import { IntelConnectorModel, type IIntelConnector } from '../connectors/intelConnector.model';
import { countIndexed, documentKey, ensureCollections, indexDocument, pruneUnseen, removeDocument } from '../index/intel.indexer';
import { intelSettingsService } from '../settings/intelSettings.service';
import { DRIVERS } from './intel.drivers';
import { SyncProgress } from './intelSync.progress';
import { IntelSyncRunModel, type IIntelSyncRun, type SyncRunStatus } from './intelSyncRun.model';

/**
 * Runs one sync. A connector syncs at most once at a time (a lease on the
 * connector row, so two server processes or a double click cannot overlap),
 * pauses are honoured between documents, and the incremental cursor is saved
 * only when the run succeeds — a failed run is simply repeated next time.
 *
 * While it runs, its progress and a heartbeat are written to the run, and the
 * lease is renewed with it: a run whose server went away stops beating, so it
 * is ended and started again (recoverInterrupted) instead of showing a
 * progress bar that never moves.
 */

const LEASE_MS = 5 * 60 * 1000;
const HEARTBEAT_MS = 30_000;
/** Progress is shown a moment later at worst; a write per document would cost more than the sync. */
const PROGRESS_WRITE_MS = 1000;
/** A queued run nobody picked up in this long was lost with its process. */
const QUEUED_LOST_MS = 2 * 60 * 60 * 1000;
const MAX_LOG = 200;
/** The last slice of the bar is the clean-up after reading. */
const READING_SHARE = 0.97;

async function finish(run: IIntelSyncRun, status: SyncRunStatus, error = '') {
  const done = status === 'SUCCESS' || status === 'PARTIAL';
  await IntelSyncRunModel.updateOne(
    { _id: run._id },
    { $set: { status, error: error.slice(0, 1000), stats: run.stats, log: run.log.slice(-MAX_LOG), finished_at: new Date(), stage: 'DONE', item: '', ...(done ? { percent: 100 } : {}) } }
  );
}

async function acquire(connectorId: string): Promise<IIntelConnector | null> {
  const now = new Date();
  return IntelConnectorModel.findOneAndUpdate(
    { _id: connectorId, $or: [{ lock_until: null }, { lock_until: { $lt: now } }] },
    { $set: { lock_until: new Date(now.getTime() + LEASE_MS), status: 'SYNCING' } },
    { new: true }
  ).lean();
}

async function isPaused(connectorId: string): Promise<boolean> {
  const [settings, connector] = await Promise.all([intelSettingsService.get(), IntelConnectorModel.findById(connectorId, { sync_paused: 1, enabled: 1 }).lean()]);
  return settings.sync.paused || !connector || connector.sync_paused || !connector.enabled;
}

/** Writes a running run's progress, and keeps its lease, until stopped. A finished run is never touched again. */
function trackProgress(run: IIntelSyncRun): { progress: SyncProgress; stop(): void } {
  let lastWrite = 0;
  const write = () => {
    lastWrite = Date.now();
    const now = new Date(lastWrite);
    Promise.all([
      IntelSyncRunModel.updateOne({ _id: run._id, status: 'RUNNING' }, { $set: { ...progress.state, stats: run.stats, heartbeat_at: now } }),
      IntelConnectorModel.updateOne({ _id: run.connector_id, lock_until: { $ne: null } }, { $set: { lock_until: new Date(lastWrite + LEASE_MS) } }),
    ]).catch((error: unknown) => logs.server.warn('intel', 'sync.progress', { error, connector: run.connector_id }));
  };
  const progress = new SyncProgress(() => {
    if (Date.now() - lastWrite >= PROGRESS_WRITE_MS) write();
  });
  const beat = setInterval(write, HEARTBEAT_MS);
  beat.unref();
  return { progress, stop: () => clearInterval(beat) };
}

interface RunState {
  stopped: boolean;
  progress: SyncProgress;
}

function buildContext(run: IIntelSyncRun, connector: IIntelConnector, entry: NonNullable<Awaited<ReturnType<typeof connectorEntry>>>, settings: Awaited<ReturnType<typeof intelSettingsService.get>>, state: RunState): SyncContext {
  const scope = scopeOf(connector.environment);
  const runId = String(run._id);
  const connectorId = String(connector._id);
  return {
    connector,
    entry,
    mode: run.mode,
    settings,
    runId,
    scope,
    cursor: { ...(connector.cursor ?? {}) },
    stats: run.stats,
    progress: state.progress.slice(0, READING_SHARE),
    log: (line) => {
      run.log.push(`${new Date().toISOString()} ${line}`.slice(0, 500));
    },
    unchanged: () => {
      run.stats.seen += 1;
      run.stats.unchanged += 1;
    },
    remove: async (externalId) => {
      await removeDocument(documentKey({ source: connector.kind, connector_id: connectorId, external_id: externalId }));
      run.stats.deleted += 1;
    },
    emit: async (doc) => {
      if (run.stats.seen >= settings.sync.max_items_per_run || (run.stats.seen % 25 === 0 && (await isPaused(connectorId)))) {
        state.stopped = true;
        return false;
      }
      run.stats.seen += 1;
      const outcome = await indexDocument({ ...doc, source: connector.kind, connector_id: connectorId, scope }, settings, runId);
      if (outcome === 'FAILED') run.stats.failed += 1;
      else if (outcome === 'UNCHANGED') run.stats.unchanged += 1;
      else run.stats.indexed += 1;
      return true;
    },
  };
}

/** Reads the source and tidies the index; answers how the run ended. */
async function perform(run: IIntelSyncRun, connector: IIntelConnector, state: RunState): Promise<{ status: SyncRunStatus; cursor: Record<string, unknown> }> {
  const entry = await connectorEntry(connector);
  if (!entry) throw new Error('The credentials this connector uses are missing: its Tech portal entry is inactive or deleted, or its Gmail account was disconnected.');
  const settings = await intelSettingsService.get();
  if (connector.kind !== 'MCP' && !(await ensureCollections(settings))) throw new Error('The knowledge index (Qdrant) is not reachable.');
  const ctx = buildContext(run, connector, entry, settings, state);
  await DRIVERS[connector.kind].sync(ctx);
  state.progress.stage('CLEANING');
  if (run.mode === 'FULL' && !state.stopped && connector.kind !== 'MCP') run.stats.deleted += await pruneUnseen(String(connector._id), String(run._id));
  return { status: state.stopped || run.stats.failed > 0 ? 'PARTIAL' : 'SUCCESS', cursor: ctx.cursor };
}

async function syncConnector(run: IIntelSyncRun, connector: IIntelConnector): Promise<void> {
  const { progress, stop } = trackProgress(run);
  const state: RunState = { stopped: false, progress };
  try {
    const { status, cursor } = await perform(run, connector, state);
    const now = new Date();
    const full = run.mode === 'FULL' && !state.stopped ? { last_full_at: now } : {};
    await IntelConnectorModel.updateOne(
      { _id: connector._id },
      { $set: { status: 'OK', last_sync_at: now, last_success_at: now, last_error: '', cursor, indexed_count: await countIndexed(String(connector._id)), lock_until: null, ...full } }
    );
    await finish(run, status);
    await writeAudit({ type: 'SYNC', action: `sync.${run.mode.toLowerCase()}`, userId: run.started_by || null, target: connector.name, environment: connector.environment, detail: JSON.stringify(run.stats) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logs.server.warn('intel', 'sync', { error, connector: run.connector_id });
    await IntelConnectorModel.updateOne({ _id: connector._id }, { $set: { status: 'ERROR', last_sync_at: new Date(), last_error: message.slice(0, 500), lock_until: null } });
    await finish(run, 'FAILED', message);
    await writeAudit({ type: 'SYNC', action: `sync.${run.mode.toLowerCase()}`, status: 'FAILED', userId: run.started_by || null, target: connector.name, detail: message });
  } finally {
    stop();
  }
}

/** A connector an admin has not finished setting up has nothing to read: the run says so instead of succeeding with nothing. */
async function skipForSetup(run: IIntelSyncRun, connector: IIntelConnector, reason: string): Promise<void> {
  await IntelConnectorModel.updateOne({ _id: connector._id }, { $set: { status: 'IDLE', last_sync_at: new Date(), last_error: '', lock_until: null } });
  await finish(run, 'SKIPPED', reason);
}

export async function runSync(runId: string): Promise<void> {
  const run = await IntelSyncRunModel.findById(runId).lean();
  if (!run || run.status !== 'QUEUED') return;
  if (await isPaused(run.connector_id)) return finish(run, 'SKIPPED', 'Sync is paused or the connector is disabled.');
  const connector = await acquire(run.connector_id);
  if (!connector) return finish(run, 'SKIPPED', 'Another sync of this connector is still running.');
  const setup = DRIVERS[connector.kind].setup(connector);
  if (setup) return skipForSetup(run, connector, setup);
  const now = new Date();
  await IntelSyncRunModel.updateOne({ _id: run._id }, { $set: { status: 'RUNNING', started_at: now, heartbeat_at: now, percent: 0, stage: 'STARTING' } });
  return syncConnector(run, connector);
}

/** The run of a connector that is waiting or running, if there is one. */
export async function activeRunId(connectorId: string): Promise<string | null> {
  const run = await IntelSyncRunModel.findOne({ connector_id: connectorId, status: { $in: ['QUEUED', 'RUNNING'] } }, { _id: 1 }).lean();
  return run ? String(run._id) : null;
}

export async function createRun(connector: Pick<IIntelConnector, '_id' | 'name' | 'kind'>, mode: SyncMode, trigger: IIntelSyncRun['trigger'], startedBy = ''): Promise<string> {
  const run = await IntelSyncRunModel.create({ connector_id: String(connector._id), connector_name: connector.name, kind: connector.kind, mode, trigger, started_by: startedBy });
  return String(run._id);
}

const INTERRUPTED = 'The server restarted during this sync. It is started again automatically.';

/**
 * Ends runs whose server went away (a deploy, a crash) and frees their
 * connectors. Answers the connectors that should sync again now.
 */
export async function recoverInterrupted(now = Date.now()): Promise<string[]> {
  const silent = new Date(now - LEASE_MS);
  // A run from before heartbeats existed has none: its start says how old it is.
  const stale = { $or: [{ heartbeat_at: { $lt: silent } }, { heartbeat_at: null, started_at: { $lt: silent } }] };
  const dead = await IntelSyncRunModel.find({ $or: [{ status: 'RUNNING', ...stale }, { status: 'QUEUED', created_at: { $lt: new Date(now - QUEUED_LOST_MS) } }] }, { connector_id: 1 }).lean();
  if (dead.length === 0) return [];
  const connectorIds = [...new Set(dead.map((r) => r.connector_id))];
  await IntelSyncRunModel.updateMany({ _id: { $in: dead.map((r) => r._id) } }, { $set: { status: 'FAILED', error: INTERRUPTED, finished_at: new Date(now), stage: 'DONE', item: '' } });
  await IntelConnectorModel.updateMany({ _id: { $in: connectorIds }, status: 'SYNCING' }, { $set: { status: 'IDLE', lock_until: null } });
  logs.server.warn('intel', 'sync.recover', { msg: 'interrupted syncs ended', runs: dead.length });
  return connectorIds;
}
