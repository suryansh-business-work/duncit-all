import { logs } from '@observability/log';
import { can, isSimulatorAdmin, type SimulatorActor } from './access/simulatorAccess.service';
import { SimulatorEventModel } from './events/simulatorEvent.model';
import { SimulatorPublicationModel } from './publish/simulatorPublication.model';
import { SimulatorRecordingModel } from './recordings/simulatorRecording.model';
import { SimulatorApplicationModel } from './registry/simulatorApplication.model';
import { SimulatorDeviceModel } from './registry/simulatorDevice.model';
import { SimulatorRenderModel } from './renders/simulatorRender.model';
import { SimulatorScenarioRunModel } from './scenarios/simulatorScenario.model';
import { SimulatorSessionModel } from './sessions/simulatorSession.model';
import { simulatorSettings } from './settings/simulatorSettings.store';
import { LIVE_STATUSES, RENDER_PENDING } from './simulator.constants';
import { SimulatorProjectModel } from './studio/simulatorProject.model';
import { SimulatorAccountModel } from './vault/simulatorAccount.model';
import { ALL_APPLICATIONS } from './vault/simulatorAccount.place';
import { isExpired, rotationStatus } from './vault/simulatorAccount.pub';
import { isWorkerConfigured, workerJson, type WorkerKind } from './worker/simulatorWorker.client';
import type { WorkerLoad } from './worker/simulatorWorker.types';

/** Every figure on the Overview, read from where it lives. Nothing is estimated or filled in. */

export interface OverviewFilter {
  days?: number | null;
  environment?: string | null;
  application_key?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The worker's own figures; `connected: false` when it is not there to ask. */
async function loadOf(kind: WorkerKind) {
  const configured = await isWorkerConfigured(kind);
  const load = configured ? await workerJson<WorkerLoad>(kind, '/load', { timeoutMs: 4_000 }).catch(() => null) : null;
  return {
    kind,
    configured,
    connected: load !== null,
    version: load?.version ?? '',
    cpu_percent: load?.cpu_percent ?? 0,
    memory_mb: load?.memory_mb ?? 0,
    memory_limit_mb: load?.memory_limit_mb ?? 0,
    disk_free_mb: load?.disk_free_mb ?? 0,
    active: load?.active ?? 0,
    capacity: load?.capacity ?? 0,
  };
}

type Warning = { code: string; count: number };

async function warnings(): Promise<Warning[]> {
  const settings = await simulatorSettings();
  const accounts = await SimulatorAccountModel.find({ status: 'ACTIVE' }).lean();
  const since = new Date(Date.now() - DAY_MS);
  const denied = await SimulatorEventModel.countDocuments({ category: { $in: ['SECURITY', 'CREDENTIAL_USAGE'] }, result: 'DENIED', at: { $gte: since } });
  const found: Warning[] = [
    { code: 'EMERGENCY_STOP', count: Number(settings.emergency_stop) },
    { code: 'PRODUCTION_ENABLED', count: Number(settings.production.enabled) },
    { code: 'ACCOUNTS_EXPIRED', count: accounts.filter((account) => isExpired(account)).length },
    { code: 'ACCOUNTS_OVERDUE', count: accounts.filter((account) => rotationStatus(account) === 'OVERDUE').length },
    { code: 'ACCOUNTS_FAILING', count: accounts.filter((account) => account.failures_in_a_row >= 3).length },
    { code: 'DENIED_TODAY', count: denied },
  ];
  return found.filter((entry) => entry.count > 0);
}

const sumOf = async (model: { aggregate: (pipeline: never[]) => PromiseLike<unknown[]> }, match: Record<string, unknown>): Promise<number> => {
  const rows = (await model.aggregate([{ $match: match }, { $group: { _id: null, bytes: { $sum: '$size_bytes' } } }] as never[])) as { bytes: number }[];
  return rows[0]?.bytes ?? 0;
};

const rate = (good: number, all: number): number | null => (all > 0 ? Math.round((good / all) * 1000) / 10 : null);

export async function simulatorOverview(filter: OverviewFilter, actor: SimulatorActor) {
  const days = Math.min(90, Math.max(1, Math.round(filter.days ?? 7)));
  const since = new Date(Date.now() - days * DAY_MS);
  const where = { ...(filter.environment ? { environment: filter.environment } : {}), ...(filter.application_key ? { application_key: filter.application_key } : {}) };
  const sharedToo = filter.application_key ? { application_key: { $in: [filter.application_key, ALL_APPLICATIONS] } } : {};
  const admin = isSimulatorAdmin(actor);
  const mine = admin ? {} : { owner_id: actor.id };
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const signIns = { ...where, ...(admin ? {} : { actor_id: actor.id }), category: 'AUTHENTICATION', type: 'SIGN_IN', at: { $gte: since } };
  /** What belongs to the whole simulator, for the people who run it. */
  const forAdmin = (count: () => Promise<number>): Promise<number> => (admin ? count() : Promise.resolve(0));
  const renders = (status: unknown) => SimulatorRenderModel.countDocuments({ ...mine, status, created_at: { $gte: since } });
  const security = can(actor, 'simulator.logs.security');

  const [active, devices, applications, accounts, recordingsToday, signInsOk, signInsFailed, runs, passed, projects, pending, completed, failed, published, recordingBytes, renderBytes, browser, render] = await Promise.all([
    SimulatorSessionModel.countDocuments({ ...mine, ...where, status: { $in: LIVE_STATUSES } }),
    SimulatorDeviceModel.countDocuments({ archived: false }),
    SimulatorApplicationModel.countDocuments({ enabled: true, ...(filter.environment ? { environment: filter.environment } : {}), ...(filter.application_key ? { key: filter.application_key } : {}) }),
    forAdmin(async () => SimulatorAccountModel.countDocuments({ status: 'ACTIVE', ...where, ...sharedToo })),
    SimulatorRecordingModel.countDocuments({ ...mine, ...where, created_at: { $gte: today } }),
    SimulatorEventModel.countDocuments({ ...signIns, result: 'OK' }),
    SimulatorEventModel.countDocuments({ ...signIns, result: 'FAILED' }),
    SimulatorScenarioRunModel.countDocuments({ ...mine, status: { $in: ['PASSED', 'FAILED'] }, started_at: { $gte: since } }),
    SimulatorScenarioRunModel.countDocuments({ ...mine, status: 'PASSED', started_at: { $gte: since } }),
    SimulatorProjectModel.countDocuments(mine),
    SimulatorRenderModel.countDocuments({ ...mine, status: { $in: RENDER_PENDING } }),
    renders('COMPLETED'),
    renders({ $in: ['FAILED', 'DEAD'] }),
    SimulatorPublicationModel.countDocuments({ target: 'LEARNINGS', status: 'PUBLISHED' }),
    forAdmin(() => sumOf(SimulatorRecordingModel, { status: 'READY' })),
    forAdmin(() => sumOf(SimulatorRenderModel, { status: 'COMPLETED' })),
    loadOf('browser'),
    loadOf('render'),
  ]);

  return {
    days,
    active_sessions: active,
    devices,
    applications,
    accounts,
    recordings_today: recordingsToday,
    sign_ins_ok: signInsOk,
    sign_ins_failed: signInsFailed,
    automation_runs: runs,
    automation_success_rate: rate(passed, runs),
    video_projects: projects,
    renders_pending: pending,
    renders_completed: completed,
    renders_failed: failed,
    tutorials_published: published,
    storage_bytes: recordingBytes + renderBytes,
    workers: [browser, render],
    warnings: security
      ? await warnings().catch((error: unknown) => {
          logs.server.warn('simulator', 'overview', { error });
          return [];
        })
      : [],
  };
}
