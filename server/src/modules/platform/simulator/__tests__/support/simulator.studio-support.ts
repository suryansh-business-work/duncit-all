import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import type { GraphQLError } from 'graphql';
import type { SimulatorActor } from '../../access/simulatorAccess.service';
import { SimulatorEventModel } from '../../events/simulatorEvent.model';
import { SimulatorRecordingModel, type ISimulatorRecording } from '../../recordings/simulatorRecording.model';
import { SimulatorApplicationModel, type ISimulatorApplication } from '../../registry/simulatorApplication.model';
import { SimulatorDeviceModel, type ISimulatorDevice } from '../../registry/simulatorDevice.model';
import { SimulatorSessionModel, type ISimulatorSession } from '../../sessions/simulatorSession.model';
import { SimulatorSettingsModel, type SimulatorSettings } from '../../settings/simulatorSettings.model';
import { SETTINGS_KEY, clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { HUMAN_ONLY_PERMISSIONS, SIMULATOR_PERMISSIONS, type SimulatorPermission } from '../../simulator.constants';
import { SimulatorAccountModel, type ISimulatorAccount } from '../../vault/simulatorAccount.model';
import { sealVaultValue } from '../../vault/simulatorVault.crypto';
import type { WorkerFacts, WorkerRecording, WorkerSessionInfo } from '../../worker/simulatorWorker.types';

/** What the session, recording, studio, render and publishing tests of the simulator share. */

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

export const newId = (): string => new Types.ObjectId().toString();

const RUNS_IT: ReadonlySet<SimulatorPermission> = new Set<SimulatorPermission>([
  'simulator.settings.manage',
  'simulator.production.mutate',
  'simulator.credentials.manage_access',
  'simulator.video.publish',
]);

/** Everything but what only the people who run the simulator hold. */
const OPERATOR = SIMULATOR_PERMISSIONS.filter((permission) => !RUNS_IT.has(permission));

interface ActorOptions extends Partial<Omit<SimulatorActor, 'permissions'>> {
  permissions?: Iterable<SimulatorPermission>;
  plus?: readonly SimulatorPermission[];
  minus?: readonly SimulatorPermission[];
}

export function actor({ permissions = OPERATOR, plus = [], minus = [], ...rest }: ActorOptions = {}): SimulatorActor {
  const held = new Set<SimulatorPermission>([...permissions, ...plus]);
  minus.forEach((permission) => held.delete(permission));
  if (rest.kind === 'AI') HUMAN_ONLY_PERMISSIONS.forEach((permission) => held.delete(permission));
  return { id: newId(), email: 'person@duncit.com', roles: ['MARKETING_MANAGER'], kind: 'HUMAN', ...rest, permissions: held };
}

export const admin = (): SimulatorActor => actor({ permissions: SIMULATOR_PERMISSIONS });

/** The same person, with an AI acting for them. */
export const asAi = (person: SimulatorActor): SimulatorActor => actor({ ...person, kind: 'AI' });

type SettingsPatch = { [K in keyof SimulatorSettings]?: Partial<SimulatorSettings[K]> };

export async function settings(patch: SettingsPatch): Promise<void> {
  const flat = Object.entries(patch).flatMap(([key, value]): [string, unknown][] =>
    typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).map(([inner, entry]) => [`${key}.${inner}`, entry]) : [[key, value]]
  );
  await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: Object.fromEntries(flat) }, { upsert: true });
  clearSimulatorSettings();
}

let serial = 0;

export function application(over: Partial<ISimulatorApplication> = {}): Promise<ISimulatorApplication> {
  serial += 1;
  return SimulatorApplicationModel.create({
    key: `app-${serial}`,
    name: 'Duncit mWeb',
    kind: 'APP',
    environment: 'STAGING',
    base_url: 'https://mstaging.duncit.com',
    login_path: '/login',
    storage_key: 'duncit_token',
    graphql_url: 'https://mstaging.duncit.com/graphql',
    auth_types: ['EMAIL_PASSWORD'],
    navigation_hosts: ['mstaging.duncit.com'],
    resource_hosts: ['ik.imagekit.io', 'maps.example.com'],
    privacy_selectors: ['.private'],
    enabled: true,
    ...over,
  });
}

export function device(over: Partial<ISimulatorDevice> = {}): Promise<ISimulatorDevice> {
  serial += 1;
  return SimulatorDeviceModel.create({
    key: `phone-${serial}`,
    name: 'Phone',
    category: 'PHONE',
    width: 390,
    height: 844,
    scale: 3,
    browser: 'CHROMIUM',
    user_agent: 'Mobile Safari',
    touch: true,
    mobile: true,
    network_profile: 'FAST_4G',
    frame: 'PHONE_ISLAND',
    ...over,
  });
}

export const SIGN_IN_VALUE = 'Sup3r-Hidden-Value!';
export const IDENTIFIER = 'demo.host@duncit.com';

export function account(app: Pick<ISimulatorApplication, 'key' | 'environment'>, owner: SimulatorActor, over: Partial<ISimulatorAccount> = {}): Promise<ISimulatorAccount> {
  serial += 1;
  const _id = new Types.ObjectId();
  const id = _id.toString();
  return SimulatorAccountModel.create({
    _id,
    label: `Demo host ${serial}`,
    application_key: app.key,
    environment: app.environment,
    role_label: 'Host',
    expected_roles: ['HOST'],
    auth_type: 'EMAIL_PASSWORD',
    phone_extension: '+91',
    secret: { identifier: sealVaultValue(IDENTIFIER, id, 'identifier'), password: sealVaultValue(SIGN_IN_VALUE, id, 'password') },
    owner_id: owner.id,
    ai_allowed: true,
    rotated_at: new Date(),
    ...over,
  });
}

export function session(owner: SimulatorActor, over: Partial<ISimulatorSession> = {}): Promise<ISimulatorSession> {
  return SimulatorSessionModel.create({
    owner_id: owner.id,
    started_by: owner.kind,
    correlation_id: 'corr-1',
    application_id: newId(),
    application_key: 'app-x',
    application_name: 'Duncit mWeb',
    environment: 'STAGING',
    device_id: newId(),
    device_name: 'Phone',
    browser: 'CHROMIUM',
    width: 390,
    height: 844,
    scale: 3,
    mode: 'MANUAL',
    control: 'HUMAN',
    status: 'ACTIVE',
    last_activity_at: new Date('2026-11-30T10:00:00Z'),
    ...over,
  });
}

export function recording(owner: SimulatorActor, over: Partial<ISimulatorRecording> = {}): Promise<ISimulatorRecording> {
  return SimulatorRecordingModel.create({
    title: 'A walk through',
    owner_id: owner.id,
    session_id: newId(),
    environment: 'STAGING',
    status: 'READY',
    preset: '1080P',
    aspect: '9:16',
    width: 1080,
    height: 1920,
    native_width: 1080,
    native_height: 1920,
    fps: 30,
    duration_ms: 10_000,
    retention_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    started_at: new Date(),
    ...over,
  });
}

export const info = (over: Partial<WorkerSessionInfo> = {}): WorkerSessionInfo => ({
  id: 's',
  open: true,
  url: 'https://mstaging.duncit.com/home',
  title: 'Home',
  tabs: [],
  width: 390,
  height: 844,
  capture_width: 1170,
  capture_height: 2532,
  guard_ok: true,
  started_at: '2026-12-01T10:00:00.000Z',
  last_activity_at: '2026-12-01T10:05:00.000Z',
  frames: 1,
  viewers: 0,
  last_event: 0,
  ...over,
});

export const facts = (over: Partial<WorkerFacts> = {}): WorkerFacts => ({
  duration_ms: 9_500,
  width: 1080,
  height: 1920,
  fps: 30,
  codec: 'h264',
  size_bytes: 10,
  has_audio: false,
  ...over,
});

export const workerRecording = (over: Partial<WorkerRecording> = {}): WorkerRecording => ({
  id: 'r',
  state: 'RECORDING',
  duration_ms: 4_000,
  segments: 1,
  pause_reason: '',
  code: '',
  message: '',
  facts: null,
  checksum: '',
  markers: [],
  interactions: [],
  idle: [],
  ...over,
});

export const sha256 = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex');

type Options = { method?: string; body?: unknown };
type Reply = (body: never, path: string) => unknown;

/** Answers for the worker, by `METHOD /path` with every id written `:id`. A call nobody expected fails the test. */
export function workerAnswers(call: jest.Mock, routes: Record<string, unknown>): void {
  call.mockImplementation(async (_kind: string, target: string, options: Options = {}) => {
    const key = `${options.method ?? 'GET'} ${target.split('?')[0].replaceAll(/[a-f0-9]{24}/g, ':id')}`;
    if (!(key in routes)) throw new Error(`The worker was asked for ${key}`);
    const reply = routes[key];
    if (reply instanceof Error) throw reply;
    return typeof reply === 'function' ? (reply as Reply)(options.body as never, target) : reply;
  });
}

export interface WorkerCall {
  path: string;
  body: Record<string, unknown>;
  options: Record<string, unknown>;
}

export const calls = (call: jest.Mock, method: string, pattern: RegExp): WorkerCall[] =>
  call.mock.calls
    .filter(([, target, options]) => ((options as Options | undefined)?.method ?? 'GET') === method && pattern.test(String(target)))
    .map(([, target, options]) => ({ path: String(target), body: options?.body ?? {}, options: options ?? {} }));

/** A file the worker hands over. */
export const fileResponse = (bytes: Buffer | string): Response => new Response(new Uint8Array(Buffer.from(bytes)));

/** The extensions of the refusal a promise ends in. */
export async function refusal(work: Promise<unknown>): Promise<Record<string, unknown> & { message: string }> {
  const error = await work.then(
    () => {
      throw new Error('It was not refused');
    },
    (reason: GraphQLError) => reason
  );
  return { ...error.extensions, message: error.message };
}

export const events = (filter: Record<string, unknown> = {}) => SimulatorEventModel.find(filter).sort({ at: 1, _id: 1 }).lean();

/** Private and public stores in a directory of their own for a test file. */
export function useMediaDirs(): { root: string; privateDir: string; publicDir: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'simulator-test-'));
  const dirs = { root, privateDir: path.join(root, 'private'), publicDir: path.join(root, 'public') };
  const before = { VPS_PRIVATE_DIR: process.env.VPS_PRIVATE_DIR, VPS_MEDIA_DIR: process.env.VPS_MEDIA_DIR };
  fs.mkdirSync(dirs.privateDir);
  fs.mkdirSync(dirs.publicDir);
  beforeAll(() => {
    process.env.VPS_PRIVATE_DIR = dirs.privateDir;
    process.env.VPS_MEDIA_DIR = dirs.publicDir;
  });
  afterAll(() => {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  return dirs;
}

/** Until something another promise does has happened. */
export async function until<T>(check: () => Promise<T | null | undefined | false>): Promise<T> {
  for (let turn = 0; turn < 300; turn += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('It never happened');
}
