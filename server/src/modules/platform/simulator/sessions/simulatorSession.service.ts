import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { validate } from '@utils/validate';
import { can, isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import type { ISimulatorApplication } from '../registry/simulatorApplication.model';
import { hostFitsEnvironment, simulatorApplicationService } from '../registry/simulatorApplication.service';
import type { ISimulatorDevice } from '../registry/simulatorDevice.model';
import { simulatorDeviceService } from '../registry/simulatorDevice.service';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import type { SimulatorSettings } from '../settings/simulatorSettings.model';
import { LIVE_STATUSES, NETWORK_PROFILES, OBJECT_ID, SESSION_MODES, SIMULATOR_BROWSERS, type SessionControl } from '../simulator.constants';
import { badInput, conflict, forbidden } from '../simulator.errors';
import { usableAccount } from '../vault/simulatorAccount.access';
import { isGone, workerJson } from '../worker/simulatorWorker.client';
import type { WorkerSessionInfo } from '../worker/simulatorWorker.types';
import { SimulatorSessionModel, type ISimulatorSession } from './simulatorSession.model';
import { assertAiMayDrive, assertLive, drivableSession, logSession, toSessionPub, visibleSession, type SessionPub } from './simulatorSession.store';
import { linkHostsOf } from './simulatorLinks';
import { confirmSignIn, signIn } from './simulatorSignIn';

const objectId = z.string().regex(OBJECT_ID);

const launchInput = z.object({
  application_id: objectId,
  device_id: objectId,
  account_id: objectId.nullish(),
  mode: z.enum(SESSION_MODES),
  browser: z.enum(SIMULATOR_BROWSERS).nullish(),
  orientation: z.enum(['PORTRAIT', 'LANDSCAPE']).default('PORTRAIT'),
  network_profile: z.enum(NETWORK_PROFILES).nullish(),
  /** A path of the application itself: one starting // (or /\) would be another site. */
  start_path: z.string().trim().max(300).regex(/^(?:\/(?![/\\])\S*)?$/, 'Start the path with one /').default(''),
  /** Read and accepted by the person launching; without it production never opens. */
  confirm_production: z.boolean().default(false),
  /** Production only: let this session change things. Needs its own permission, and a person. */
  allow_changes: z.boolean().default(false),
});

type LaunchInput = z.infer<typeof launchInput>;

const MINUTE_MS = 60_000;

/**
 * Room for one more session. Given the session just made, it is counted again with the ones made before it:
 * two launches at once both pass the first count, and the later of the two gives its place back.
 */
async function assertRoom(actor: SimulatorActor, { limits }: SimulatorSettings, own?: ISimulatorSession): Promise<void> {
  const live = { status: { $in: LIVE_STATUSES }, ...(own ? { _id: { $lte: own._id } } : {}) };
  const counts = await Promise.all([SimulatorSessionModel.countDocuments(live), SimulatorSessionModel.countDocuments({ ...live, owner_id: actor.id })]);
  const [total, mine] = counts.map((count) => (own ? count - 1 : count));
  if (mine >= limits.max_sessions_per_user) throw conflict('You already have a simulator open. Close it first.', 'USER_LIMIT');
  if (total >= limits.max_sessions) throw conflict('Every simulator is in use. Try again when one is closed.', 'AT_CAPACITY');
}

function assertAllowed(input: LaunchInput, application: ISimulatorApplication, device: ISimulatorDevice, actor: SimulatorActor, settings: SimulatorSettings): void {
  if (settings.emergency_stop) throw forbidden('The simulator is stopped for everyone right now.', 'EMERGENCY_STOP');
  if (actor.kind === 'AI' && !settings.automation.ai_enabled) throw forbidden('AI is switched off in Simulator Settings.', 'AI_DISABLED');
  if (input.mode !== 'MANUAL' && !can(actor, 'simulator.automation.execute')) throw forbidden('You may not run automation.', 'AUTOMATION');
  if (input.mode !== 'MANUAL' && !application.ai_allowed) throw forbidden('AI may not operate this application.', 'AI_NOT_ALLOWED');
  if (actor.kind === 'AI' && input.mode === 'MANUAL') throw badInput('Choose AI or HYBRID as the session mode.', 'mode');
  if (device.archived) throw badInput('This device profile is archived.', 'device_id');
  const supported = application.device_categories.length === 0 || application.device_categories.includes(device.category);
  if (!supported) throw badInput('This application is not opened on that kind of device.', 'device_id');
  if (application.environment === 'PRODUCTION' && !input.confirm_production) {
    throw badInput('Confirm that this opens the live application.', 'confirm_production');
  }
  if (input.allow_changes && !can(actor, 'simulator.production.mutate')) throw forbidden('You may not change anything on production.', 'PRODUCTION_MUTATE');
}

/** Read-only unless this is not production, or somebody who may asked for changes. */
const readOnlyFor = (application: ISimulatorApplication, input: LaunchInput): boolean => application.environment === 'PRODUCTION' && !input.allow_changes;

function viewportOf(device: ISimulatorDevice, input: LaunchInput): { width: number; height: number } {
  const turned = input.orientation === 'LANDSCAPE' && device.height > device.width;
  return turned ? { width: device.height, height: device.width } : { width: device.width, height: device.height };
}

async function openBrowser(doc: ISimulatorSession, application: ISimulatorApplication, device: ISimulatorDevice, input: LaunchInput, settings: SimulatorSettings): Promise<WorkerSessionInfo> {
  const link_hosts = await linkHostsOf(application);
  return workerJson<WorkerSessionInfo>('browser', '/sessions', {
    method: 'POST',
    timeoutMs: 60_000,
    body: {
      id: String(doc._id),
      browser: doc.browser.toLowerCase(),
      start_url: new URL(input.start_path || '/', application.base_url).toString(),
      device: {
        width: doc.width,
        height: doc.height,
        scale: doc.scale,
        user_agent: device.user_agent,
        mobile: device.mobile,
        touch: device.touch,
        locale: device.locale,
        timezone: device.timezone,
      },
      network: doc.network_profile,
      policy: {
        navigation_hosts: [...application.navigation_hosts],
        link_hosts,
        // The shared list is one for every environment, so each session takes only the hosts its own environment may reach.
        resource_hosts: [...new Set([...application.resource_hosts, ...settings.resource_hosts.filter((name) => hostFitsEnvironment(name, application.environment))])],
        graphql_url: application.graphql_url,
        read_only: doc.read_only,
      },
      privacy: {
        mask_personal_text: settings.recording.mask_personal_text,
        selectors: [...settings.recording.privacy_selectors, ...application.privacy_selectors].slice(0, 40),
      },
      limits: { idle_ms: settings.limits.idle_minutes * MINUTE_MS, max_ms: settings.limits.max_session_minutes * MINUTE_MS },
    },
  });
}

async function failLaunch(doc: ISimulatorSession, error: unknown, actor: SimulatorActor): Promise<never> {
  const message = error instanceof Error ? error.message : 'The browser could not start';
  doc.set({ status: 'FAILED', error_code: 'LAUNCH_FAILED', error_message: message, ended_at: new Date() });
  await doc.save();
  await logSession(doc, { category: 'SESSION', type: 'LAUNCH', result: 'FAILED', actor, operation: 'createSimulatorSession', error_code: 'LAUNCH_FAILED', message });
  throw error;
}

/** Tells the worker to let go, whatever state it is in; a worker that already has is not an error. */
async function closeBrowser(doc: ISimulatorSession, reason: string): Promise<void> {
  await workerJson('browser', `/sessions/${doc._id}`, { method: 'DELETE', body: { reason } }).catch((error: unknown) => {
    if (!isGone(error)) logs.server.warn('simulator', 'closeBrowser', { error, session: String(doc._id) });
  });
}

export async function endSession(doc: ISimulatorSession, reason: string, actor: SimulatorActor | null): Promise<ISimulatorSession> {
  await closeBrowser(doc, reason);
  const signedIn = doc.auth_status === 'AUTHENTICATED';
  doc.set({ status: 'CLOSED', close_reason: reason, ended_at: new Date() });
  await doc.save();
  const duration_ms = Date.now() - doc.created_at.getTime();
  if (signedIn) await logSession(doc, { category: 'AUTHENTICATION', type: 'SIGN_OUT', result: 'OK', actor, operation: 'closeSimulatorSession', message: reason });
  await logSession(doc, { category: 'SESSION', type: 'CLOSED', result: 'OK', actor, operation: 'closeSimulatorSession', message: reason, duration_ms });
  return doc;
}

async function endMany(filter: Record<string, unknown>, reason: string, actor: SimulatorActor): Promise<number> {
  const docs = await SimulatorSessionModel.find({ ...filter, status: { $in: LIVE_STATUSES } });
  await inSequence(docs, (doc) => endSession(doc, reason, actor));
  return docs.length;
}

export const simulatorSessionService = {
  async launch(raw: unknown, actor: SimulatorActor): Promise<SessionPub> {
    const input = await validate(launchInput, raw);
    const settings = await simulatorSettings();
    const application = await simulatorApplicationService.openable(input.application_id, actor);
    const device = await simulatorDeviceService.load(input.device_id);
    assertAllowed(input, application, device, actor, settings);
    if (input.account_id) {
      const operation = input.mode === 'MANUAL' ? 'MANUAL' : 'AUTOMATION';
      await usableAccount(input.account_id, actor, { application_key: application.key, environment: application.environment, operation });
    }
    await assertRoom(actor, settings);

    const browser = input.browser ?? device.browser;
    const doc = await SimulatorSessionModel.create({
      owner_id: actor.id,
      started_by: actor.kind,
      correlation_id: randomUUID(),
      application_id: String(application._id),
      application_key: application.key,
      application_name: application.name,
      environment: application.environment,
      device_id: String(device._id),
      device_name: device.name,
      browser,
      ...viewportOf(device, input),
      scale: device.scale,
      touch: device.touch,
      frame: device.frame,
      network_profile: input.network_profile ?? device.network_profile,
      mode: input.mode,
      control: input.mode === 'AI' || actor.kind === 'AI' ? 'AI' : 'HUMAN',
      read_only: readOnlyFor(application, input),
      last_activity_at: new Date(),
    });
    await assertRoom(actor, settings, doc).catch(async (error: unknown) => {
      await SimulatorSessionModel.deleteOne({ _id: doc._id });
      throw error;
    });
    const started = Date.now();
    const info = await openBrowser(doc, application, device, input, settings).catch((error: unknown) => failLaunch(doc, error, actor));
    doc.set({ status: 'ACTIVE', url: info.url, title: info.title });
    await doc.save();
    await logSession(doc, {
      category: 'SESSION',
      type: 'LAUNCH',
      result: 'OK',
      actor,
      operation: 'createSimulatorSession',
      duration_ms: Date.now() - started,
      data: { browser, mode: input.mode, read_only: doc.read_only },
    });
    if (application.environment === 'PRODUCTION') {
      await logSession(doc, { category: 'SECURITY', type: 'PRODUCTION_OPENED', result: 'OK', actor, operation: 'createSimulatorSession', data: { read_only: doc.read_only } });
    }
    if (input.account_id) {
      await signIn(doc, input.account_id, actor).catch(async (error: unknown) => {
        await endSession(doc, 'SIGN_IN_FAILED', actor);
        throw error;
      });
    }
    return toSessionPub(doc);
  },

  async get(id: string, actor: SimulatorActor) {
    const doc = await visibleSession(id, actor);
    return toSessionPub(doc);
  },

  /** What the worker says about the browser right now; null once it is closed. */
  async live(id: string, actor: SimulatorActor): Promise<WorkerSessionInfo | null> {
    const doc = await visibleSession(id, actor);
    if (!LIVE_STATUSES.includes(doc.status)) return null;
    return workerJson<WorkerSessionInfo>('browser', `/sessions/${doc._id}`).catch((error: unknown) => {
      if (isGone(error)) return null;
      throw error;
    });
  },

  async authenticate(id: string, accountId: string, actor: SimulatorActor): Promise<SessionPub> {
    const doc = await drivableSession(id, actor);
    assertAiMayDrive(doc, actor);
    await signIn(doc, accountId, actor);
    return toSessionPub(doc);
  },

  async confirmSignIn(id: string, actor: SimulatorActor): Promise<SessionPub> {
    const doc = await drivableSession(id, actor);
    await confirmSignIn(doc, actor);
    return toSessionPub(doc);
  },

  async setControl(id: string, control: SessionControl, actor: SimulatorActor): Promise<SessionPub> {
    const doc = await drivableSession(id, actor);
    if (control === 'AI' && doc.mode === 'MANUAL') throw conflict('This session is manual: AI cannot take it.', 'MANUAL_SESSION');
    if (actor.kind === 'AI' && control === 'AI' && doc.control === 'HUMAN') throw forbidden('Only a person can give the session back to AI.', 'HUMAN_CONTROL');
    doc.control = control;
    await doc.save();
    await logSession(doc, { category: 'SESSION', type: control === 'HUMAN' ? 'HUMAN_TAKEOVER' : 'AI_RESUMED', result: 'OK', actor, operation: 'setSimulatorControl' });
    return toSessionPub(doc);
  },

  async close(id: string, actor: SimulatorActor): Promise<SessionPub> {
    const doc = await visibleSession(id, actor);
    assertLive(doc);
    return toSessionPub(await endSession(doc, doc.owner_id === actor.id ? 'REQUESTED' : 'CLOSED_BY_ADMIN', actor));
  },

  /** Every browser signed in with an account that was just revoked or changed hands. */
  closeForAccount: (accountId: string, actor: SimulatorActor) => endMany({ account_id: accountId }, 'ACCOUNT_REVOKED', actor),

  closeForApplication: (applicationId: string, actor: SimulatorActor) => endMany({ application_id: applicationId }, 'APPLICATION_DISABLED', actor),

  async closeAll(actor: SimulatorActor): Promise<number> {
    if (!isSimulatorAdmin(actor)) throw forbidden('Only a simulator administrator can stop everything.');
    return endMany({}, 'EMERGENCY_STOP', actor);
  },
};
