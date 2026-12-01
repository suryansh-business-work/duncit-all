/**
 * App Web Simulator: the vocabulary every file of the module shares.
 *
 * Duncit's roles are whole-portal seats, so the fine-grained permissions below
 * are this module's own. A person's set is decided on the server for every
 * operation (access/simulatorAccess.service.ts); no client ever sends one.
 */

export const SIMULATOR_PERMISSIONS = [
  'simulator.view',
  'simulator.launch',
  'simulator.interact',
  'simulator.automation.execute',
  'simulator.production.access',
  'simulator.production.mutate',
  'simulator.credentials.view_metadata',
  'simulator.credentials.create',
  'simulator.credentials.update',
  'simulator.credentials.use',
  'simulator.credentials.rotate',
  'simulator.credentials.revoke',
  'simulator.credentials.manage_access',
  'simulator.recordings.create',
  'simulator.recordings.view',
  'simulator.recordings.download',
  'simulator.recordings.delete',
  'simulator.video.edit',
  'simulator.video.render',
  'simulator.video.generate',
  'simulator.video.publish',
  'simulator.logs.view',
  'simulator.logs.security',
  'simulator.settings.manage',
  'simulator.mcp.execute',
] as const;

export type SimulatorPermission = (typeof SIMULATOR_PERMISSIONS)[number];

export const SUPER_ADMIN = 'SUPER_ADMIN';

/** Changing what customers own on production is never anyone's by default but the Super Admin's. */
const NEVER_BY_DEFAULT: ReadonlySet<SimulatorPermission> = new Set<SimulatorPermission>(['simulator.production.mutate']);

const OPERATOR: readonly SimulatorPermission[] = [
  'simulator.view',
  'simulator.launch',
  'simulator.interact',
  'simulator.automation.execute',
  'simulator.credentials.view_metadata',
  'simulator.credentials.use',
  'simulator.recordings.create',
  'simulator.recordings.view',
  'simulator.recordings.download',
  'simulator.mcp.execute',
];

const EDITOR: readonly SimulatorPermission[] = ['simulator.video.edit', 'simulator.video.render', 'simulator.video.generate'];

/** What each Duncit role may do until Access Management says otherwise. */
export const DEFAULT_ROLE_PERMISSIONS: Readonly<Record<string, readonly SimulatorPermission[]>> = {
  TECH_MANAGER: SIMULATOR_PERMISSIONS.filter((permission) => !NEVER_BY_DEFAULT.has(permission)),
  TESTS_MANAGER: [...OPERATOR, 'simulator.video.edit', 'simulator.logs.view'],
  MARKETING_MANAGER: [...OPERATOR, ...EDITOR, 'simulator.video.publish'],
  MARKETING_EDITOR: [...OPERATOR, ...EDITOR],
  SUPPORT_MANAGER: [...OPERATOR, ...EDITOR, 'simulator.video.publish'],
  SUPPORT_USER: ['simulator.view', 'simulator.launch', 'simulator.interact', 'simulator.credentials.view_metadata', 'simulator.credentials.use', 'simulator.recordings.create', 'simulator.recordings.view'],
  // The door to this module alone in the Tech console: what else it opens is granted person by person.
  SIMULATOR_USER: ['simulator.view'],
};

/** The roles Access Management lists, in its order. */
export const MANAGED_ROLES: readonly string[] = [SUPER_ADMIN, ...Object.keys(DEFAULT_ROLE_PERMISSIONS)];

/** What an AI acting for somebody may never do, whoever that somebody is. */
export const HUMAN_ONLY_PERMISSIONS: ReadonlySet<SimulatorPermission> = new Set<SimulatorPermission>([
  'simulator.production.mutate',
  'simulator.credentials.create',
  'simulator.credentials.update',
  'simulator.credentials.rotate',
  'simulator.credentials.revoke',
  'simulator.credentials.manage_access',
  'simulator.recordings.delete',
  'simulator.settings.manage',
]);

export const SIMULATOR_ENVIRONMENTS = ['STAGING', 'PRODUCTION', 'DEVELOPMENT', 'LOCAL', 'CUSTOM'] as const;
export type SimulatorEnvironment = (typeof SIMULATOR_ENVIRONMENTS)[number];

export const SIMULATOR_BROWSERS = ['CHROMIUM', 'FIREFOX', 'WEBKIT'] as const;
export type SimulatorBrowser = (typeof SIMULATOR_BROWSERS)[number];

export const SIMULATOR_AUTH_TYPES = ['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD', 'HUMAN_ASSISTED'] as const;
export type SimulatorAuthType = (typeof SIMULATOR_AUTH_TYPES)[number];

export const SESSION_MODES = ['MANUAL', 'AI', 'HYBRID'] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

export const SESSION_CONTROLS = ['HUMAN', 'AI'] as const;
export type SessionControl = (typeof SESSION_CONTROLS)[number];

export const SESSION_STATUSES = ['STARTING', 'ACTIVE', 'AUTHENTICATION_REQUIRED', 'CLOSED', 'FAILED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

/** The statuses that hold a browser open. */
export const LIVE_STATUSES: readonly SessionStatus[] = ['STARTING', 'ACTIVE', 'AUTHENTICATION_REQUIRED'];

export const AUTH_STATUSES = ['NONE', 'AUTHENTICATED', 'AUTHENTICATION_REQUIRED', 'FAILED'] as const;
export type AuthStatus = (typeof AUTH_STATUSES)[number];

export const NETWORK_PROFILES = ['NONE', 'FAST_4G', 'SLOW_4G', 'SLOW_3G', 'OFFLINE'] as const;
export type NetworkProfile = (typeof NETWORK_PROFILES)[number];

export const RECORDING_STATUSES = ['RECORDING', 'PAUSED', 'FINALIZING', 'READY', 'FAILED', 'DELETED'] as const;
export type RecordingStatus = (typeof RECORDING_STATUSES)[number];

export const RENDER_STATUSES = ['QUEUED', 'PREPARING', 'PROCESSING', 'RENDERING', 'VALIDATING', 'UPLOADING', 'COMPLETED', 'FAILED', 'CANCELLED', 'DEAD'] as const;
export type RenderStatus = (typeof RENDER_STATUSES)[number];

/** The statuses that occupy the render worker or wait for it. */
export const RENDER_PENDING: readonly RenderStatus[] = ['QUEUED', 'PREPARING', 'PROCESSING', 'RENDERING', 'VALIDATING', 'UPLOADING'];
export const RENDER_RUNNING: readonly RenderStatus[] = RENDER_PENDING.filter((status) => status !== 'QUEUED');

export const PUBLICATION_TARGETS = ['LEARNINGS', 'SOCIAL'] as const;
export type PublicationTarget = (typeof PUBLICATION_TARGETS)[number];

export const LOG_CATEGORIES = [
  'AUTHENTICATION',
  'CREDENTIAL_USAGE',
  'SESSION',
  'INTERACTION',
  'AUTOMATION',
  'CONSOLE',
  'NETWORK',
  'RECORDING',
  'VIDEO',
  'MCP',
  'SECURITY',
  'PUBLISHING',
] as const;
export type LogCategory = (typeof LOG_CATEGORIES)[number];

/** Kept as a hash chain, and read only by whoever may see security records. */
export const SECURITY_CATEGORIES: ReadonlySet<LogCategory> = new Set<LogCategory>(['AUTHENTICATION', 'CREDENTIAL_USAGE', 'MCP', 'SECURITY']);

export const ACTOR_KINDS = ['HUMAN', 'AI', 'SYSTEM'] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

export const LOG_RESULTS = ['OK', 'FAILED', 'DENIED', 'INFO'] as const;
export type LogResult = (typeof LOG_RESULTS)[number];

export const OBJECT_ID = /^[a-f0-9]{24}$/;
export const HOST_NAME = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
export const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|host\.docker\.internal)$/;
