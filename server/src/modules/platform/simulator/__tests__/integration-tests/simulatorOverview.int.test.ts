jest.mock('../../worker/simulatorWorker.client', () => ({ isWorkerConfigured: jest.fn(), workerJson: jest.fn() }));

import type { Model } from 'mongoose';
import { logs } from '@observability/log';
import { recordSimulatorEvent } from '../../events/simulatorEvent.recorder';
import { SimulatorPublicationModel } from '../../publish/simulatorPublication.model';
import { SimulatorRecordingModel } from '../../recordings/simulatorRecording.model';
import { SimulatorApplicationModel } from '../../registry/simulatorApplication.model';
import { SimulatorDeviceModel } from '../../registry/simulatorDevice.model';
import { SimulatorRenderModel } from '../../renders/simulatorRender.model';
import { SimulatorScenarioRunModel } from '../../scenarios/simulatorScenario.model';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { SimulatorSettingsModel } from '../../settings/simulatorSettings.model';
import { clearSimulatorSettings, SETTINGS_KEY } from '../../settings/simulatorSettings.store';
import { simulatorOverview } from '../../simulatorOverview.service';
import { SimulatorProjectModel } from '../../studio/simulatorProject.model';
import { SimulatorAccountModel } from '../../vault/simulatorAccount.model';
import { isWorkerConfigured, workerJson } from '../../worker/simulatorWorker.client';
import { actor, deviceInput, holding, newId, productionApplication, stagingApplication } from '../support/coreFixtures';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

beforeEach(() => {
  jest.mocked(isWorkerConfigured).mockResolvedValue(false);
});
afterEach(() => {
  clearSimulatorSettings();
  jest.restoreAllMocks();
});

/** A document that counts, whatever else its model would want of it. */
async function put<T>(model: Model<T>, over: Record<string, unknown>): Promise<void> {
  await model.collection.insertOne({ created_at: new Date(), ...over } as never);
}

const session = (over: Record<string, unknown>) => put(SimulatorSessionModel, { status: 'ACTIVE', environment: 'STAGING', application_key: 'partners', ...over });
const render = (over: Record<string, unknown>) => put(SimulatorRenderModel, { idempotency_key: newId(), status: 'COMPLETED', ...over });
const account = (over: Record<string, unknown>) =>
  put(SimulatorAccountModel, { label: newId(), status: 'ACTIVE', environment: 'STAGING', application_key: 'partners', expires_at: null, rotated_at: new Date(), rotate_every_days: 0, failures_in_a_row: 0, ...over });

describe('the overview of a stack nothing happened on', () => {
  it('is zeroes, and no success rate rather than a made-up one', async () => {
    expect(await simulatorOverview({}, actor())).toEqual({
      days: 7,
      active_sessions: 0,
      devices: 0,
      applications: 0,
      accounts: 0,
      recordings_today: 0,
      sign_ins_ok: 0,
      sign_ins_failed: 0,
      automation_runs: 0,
      automation_success_rate: null,
      video_projects: 0,
      renders_pending: 0,
      renders_completed: 0,
      renders_failed: 0,
      tutorials_published: 0,
      storage_bytes: 0,
      workers: ['browser', 'render'].map((kind) => ({ kind, configured: false, connected: false, version: '', cpu_percent: 0, memory_mb: 0, memory_limit_mb: 0, disk_free_mb: 0, active: 0, capacity: 0 })),
      // Production is open on a new stack (behind its own permission and confirmation), and the overview keeps saying so.
      warnings: [{ code: 'PRODUCTION_ENABLED', count: 1 }],
    });
    expect(workerJson).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 7],
    [null, 7],
    [0, 1],
    [-5, 1],
    [30.4, 30],
    [900, 90],
  ])('looks back %s as %i days', async (days, expected) => {
    expect((await simulatorOverview({ days }, actor())).days).toBe(expected);
  });
});

describe('the figures', () => {
  const me = holding(['simulator.view']);
  const other = newId();

  beforeEach(async () => {
    await session({ owner_id: me.id });
    await session({ owner_id: me.id, status: 'AUTHENTICATION_REQUIRED', environment: 'PRODUCTION', application_key: 'mweb' });
    await session({ owner_id: other, status: 'STARTING' });
    await session({ owner_id: me.id, status: 'CLOSED' });
    await SimulatorDeviceModel.create([deviceInput(), deviceInput({ key: 'away', archived: true })]);
    await SimulatorApplicationModel.create([stagingApplication(), stagingApplication({ key: 'off', enabled: false }), productionApplication()]);
    await account({ authorized_roles: [] });
    await account({ status: 'REVOKED' });
    await put(SimulatorRecordingModel, { owner_id: me.id, status: 'READY', size_bytes: 100, environment: 'STAGING', application_key: 'partners' });
    await put(SimulatorRecordingModel, { owner_id: other, status: 'READY', size_bytes: 20, created_at: daysAgo(2) });
    await put(SimulatorRecordingModel, { owner_id: other, status: 'DELETED', size_bytes: 5000 });
    for (const status of ['PASSED', 'PASSED', 'FAILED', 'CANCELLED', 'RUNNING']) await put(SimulatorScenarioRunModel, { owner_id: me.id, status, started_at: daysAgo(1) });
    await put(SimulatorScenarioRunModel, { owner_id: other, status: 'FAILED', started_at: daysAgo(1) });
    await put(SimulatorScenarioRunModel, { owner_id: me.id, status: 'FAILED', started_at: daysAgo(20) });
    await put(SimulatorProjectModel, { owner_id: me.id });
    await put(SimulatorProjectModel, { owner_id: other });
    await render({ owner_id: me.id, size_bytes: 7 });
    await render({ owner_id: me.id, status: 'COMPLETED', size_bytes: 1, created_at: daysAgo(20) });
    for (const status of ['QUEUED', 'RENDERING', 'FAILED', 'DEAD', 'CANCELLED']) await render({ owner_id: me.id, status, size_bytes: 999 });
    await render({ owner_id: other, status: 'QUEUED' });
    for (const [target, status] of [['LEARNINGS', 'PUBLISHED'], ['LEARNINGS', 'DRAFT'], ['SOCIAL', 'PUBLISHED']]) await put(SimulatorPublicationModel, { target, status });
    const signIn = (result: 'OK' | 'FAILED', over: Record<string, unknown> = {}) =>
      recordSimulatorEvent({ category: 'AUTHENTICATION', type: 'SIGN_IN', result, environment: 'STAGING', application_key: 'partners', ...over });
    const mine = { actor: { id: me.id, kind: 'HUMAN' } };
    await signIn('OK', mine);
    await signIn('FAILED', mine);
    await signIn('FAILED', { ...mine, environment: 'PRODUCTION' });
    await signIn('OK', { ...mine, at: daysAgo(20) });
    await signIn('OK', { actor: { id: other, kind: 'HUMAN' } });
    await recordSimulatorEvent({ category: 'AUTHENTICATION', type: 'SIGN_OUT', result: 'OK' });
  });

  it('are your own work, counted from what is really there', async () => {
    expect(await simulatorOverview({}, me)).toMatchObject({
      active_sessions: 2,
      devices: 1,
      applications: 2,
      accounts: 0,
      recordings_today: 1,
      sign_ins_ok: 1,
      sign_ins_failed: 2,
      automation_runs: 3,
      automation_success_rate: 66.7,
      video_projects: 1,
      renders_pending: 2,
      renders_completed: 1,
      renders_failed: 2,
      tutorials_published: 1,
      storage_bytes: 0,
      warnings: [],
    });
  });

  it('are everybody’s for who runs the simulator', async () => {
    expect(await simulatorOverview({}, actor())).toMatchObject({ active_sessions: 3, accounts: 1, sign_ins_ok: 2, storage_bytes: 128, automation_runs: 4, automation_success_rate: 50, video_projects: 2, renders_pending: 3 });
    expect(await simulatorOverview({ environment: 'PRODUCTION' }, actor())).toMatchObject({ accounts: 0 });
  });

  it('follow the environment, application and period asked for', async () => {
    expect(await simulatorOverview({ environment: 'PRODUCTION' }, me)).toMatchObject({ active_sessions: 1, applications: 1, accounts: 0, sign_ins_ok: 0, sign_ins_failed: 1, recordings_today: 0 });
    expect(await simulatorOverview({ application_key: 'mweb' }, me)).toMatchObject({ active_sessions: 1, applications: 0, sign_ins_ok: 0 });
    expect(await simulatorOverview({ application_key: 'partners' }, me)).toMatchObject({ applications: 2 });
    await account({ application_key: 'ALL' });
    expect(await simulatorOverview({ application_key: 'partners' }, actor())).toMatchObject({ accounts: 2 });
    expect(await simulatorOverview({ application_key: 'mweb' }, actor())).toMatchObject({ accounts: 1 });
    expect(await simulatorOverview({ days: 30 }, me)).toMatchObject({ sign_ins_ok: 2, automation_runs: 4, automation_success_rate: 50, renders_completed: 2 });
  });
});

describe('the workers', () => {
  it('show their own figures', async () => {
    jest.mocked(isWorkerConfigured).mockResolvedValue(true);
    jest.mocked(workerJson).mockImplementation(async (kind) => {
      if (kind === 'render') throw new Error('down');
      return { role: 'browser', version: '1.2.3', uptime_s: 1, cpu_percent: 40, memory_mb: 512, memory_limit_mb: 2048, disk_free_mb: 900, active: 1, capacity: 2 };
    });
    const { workers } = await simulatorOverview({}, actor());
    expect(workers).toEqual([
      { kind: 'browser', configured: true, connected: true, version: '1.2.3', cpu_percent: 40, memory_mb: 512, memory_limit_mb: 2048, disk_free_mb: 900, active: 1, capacity: 2 },
      { kind: 'render', configured: true, connected: false, version: '', cpu_percent: 0, memory_mb: 0, memory_limit_mb: 0, disk_free_mb: 0, active: 0, capacity: 0 },
    ]);
    expect(workerJson).toHaveBeenCalledWith('browser', '/load', { timeoutMs: 4_000 });
  });
});

describe('the warnings', () => {
  const trouble = async () => {
    await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: { emergency_stop: true, production: { enabled: true } } }, { upsert: true });
    clearSimulatorSettings();
    await account({ expires_at: daysAgo(1) });
    await account({ rotated_at: daysAgo(40), rotate_every_days: 30 });
    await account({ failures_in_a_row: 3 });
    await account({ failures_in_a_row: 2 });
    await account({ status: 'REVOKED', expires_at: daysAgo(1), failures_in_a_row: 9 });
    await recordSimulatorEvent({ category: 'SECURITY', type: 'PERMISSION_DENIED', result: 'DENIED' });
    await recordSimulatorEvent({ category: 'CREDENTIAL_USAGE', type: 'USE_REFUSED', result: 'DENIED' });
    await recordSimulatorEvent({ category: 'SECURITY', type: 'PERMISSION_DENIED', result: 'DENIED', at: daysAgo(2) });
    await recordSimulatorEvent({ category: 'SECURITY', type: 'ACCESS_CHANGED', result: 'OK' });
  };

  it('say what needs a look, and how much of it', async () => {
    await trouble();
    expect((await simulatorOverview({}, actor())).warnings).toEqual([
      { code: 'EMERGENCY_STOP', count: 1 },
      { code: 'PRODUCTION_ENABLED', count: 1 },
      { code: 'ACCOUNTS_EXPIRED', count: 1 },
      { code: 'ACCOUNTS_OVERDUE', count: 1 },
      { code: 'ACCOUNTS_FAILING', count: 1 },
      { code: 'DENIED_TODAY', count: 2 },
    ]);
  });

  it('are for who may read security records', async () => {
    await trouble();
    expect((await simulatorOverview({}, holding(['simulator.view', 'simulator.settings.manage']))).warnings).toEqual([]);
  });

  it('that cannot be read leave the rest of the page standing', async () => {
    await session({ owner_id: newId() });
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    jest.spyOn(SimulatorAccountModel, 'find').mockImplementation(() => {
      throw new Error('down');
    });
    expect(await simulatorOverview({}, actor())).toMatchObject({ active_sessions: 1, warnings: [] });
    expect(warn).toHaveBeenCalledWith('simulator', 'overview', { error: expect.any(Error) });
  });
});
