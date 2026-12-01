import { fireEvent, screen, within } from '@testing-library/react';
import { ops } from './ops';
import { graphQlFailure } from './portal-security.mock';
import type { AccessOverview, PersonAccess, RoleAccess } from '../../src/pages/app-web-simulator/access/queries';
import type { DeviceRow } from '../../src/pages/app-web-simulator/devices/queries';
import type { LogEvent } from '../../src/pages/app-web-simulator/logs/queries';
import type { ApplicationRow } from '../../src/pages/app-web-simulator/settings/applications/queries';
import type { Settings } from '../../src/pages/app-web-simulator/settings/general/queries';
import type { AccountRow, VaultApplication } from '../../src/pages/app-web-simulator/vault/queries';

/** Ids in the shape a person's id has. */
export const ASHA = 'a'.repeat(24);
export const RAVI = 'b'.repeat(24);

/** What the signed-in person holds. */
export function holds(...permissions: string[]) {
  ops.q.TechMySimulatorAccess = { data: { mySimulatorAccess: { user_id: ASHA, actor_kind: 'HUMAN', permissions, is_admin: permissions.includes('simulator.settings.manage') } } };
}

export const refusal = (message: string, code = 'BAD_USER_INPUT') => graphQlFailure(code, message);

/** Opens a MUI select by its label and picks options by their text. */
export async function choose(label: string | RegExp, ...names: string[]) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  const list = await screen.findByRole('listbox');
  names.forEach((name) => fireEvent.click(within(list).getByText(name)));
  if (names.length > 1) fireEvent.keyDown(list, { key: 'Escape' });
}

export const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

export const device = (over: Partial<DeviceRow> = {}): DeviceRow => ({
  id: 'dev-1',
  key: 'pixel-9',
  name: 'Pixel 9',
  vendor: 'Google',
  category: 'PHONE',
  width: 412,
  height: 924,
  scale: 2.6,
  capture_width: 1070,
  capture_height: 2402,
  browser: 'CHROMIUM',
  user_agent: 'UA/1',
  touch: true,
  mobile: true,
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  network_profile: 'NONE',
  frame: 'PHONE_PUNCH',
  safe_area_top: 24,
  safe_area_bottom: 16,
  is_system: true,
  archived: false,
  updated_at: '2026-11-20T10:30:00.000Z',
  ...over,
});

export const account = (over: Partial<AccountRow> = {}): AccountRow => ({
  id: 'acc-1',
  label: 'Demo host',
  application_key: 'mweb',
  environment: 'STAGING',
  role_label: 'Host with pods',
  expected_roles: ['HOST'],
  auth_type: 'EMAIL_PASSWORD',
  identifier_hint: 'd•••@duncit.com',
  owner_id: ASHA,
  owner_name: 'Asha Rao',
  authorized_user_ids: [RAVI],
  authorized_roles: ['TESTS_MANAGER'],
  allowed_operations: ['MANUAL', 'RECORDING'],
  ai_allowed: false,
  status: 'ACTIVE',
  expired: false,
  expires_at: null,
  rotated_at: '2026-11-01T09:00:00.000Z',
  rotate_every_days: 30,
  rotation_status: 'DUE_SOON',
  last_used_at: '2026-11-21T09:00:00.000Z',
  last_success_at: '2026-11-21T09:00:00.000Z',
  last_failure_at: null,
  last_failure_code: '',
  failures_in_a_row: 0,
  revoked_at: null,
  revoke_reason: '',
  notes: 'Used for demos',
  updated_at: '2026-11-21T09:00:00.000Z',
  ...over,
});

export const vaultApplication = (over: Partial<VaultApplication> = {}): VaultApplication => ({
  id: 'app-1',
  key: 'mweb',
  name: 'Duncit',
  environment: 'STAGING',
  auth_types: ['GUEST', 'EMAIL_PASSWORD', 'PHONE_PASSWORD'],
  ...over,
});

export const role = (over: Partial<RoleAccess> = {}): RoleAccess => ({
  role: 'TESTS_MANAGER',
  permissions: ['simulator.view'],
  default_permissions: ['simulator.view'],
  customized: false,
  locked: false,
  ...over,
});

export const person = (over: Partial<PersonAccess> = {}): PersonAccess => ({
  id: 'grant-1',
  subject_type: 'USER',
  subject: RAVI,
  subject_name: 'Ravi Menon',
  permissions: ['simulator.view', 'simulator.launch'],
  note: 'Covers for the team',
  updated_by_name: 'Asha Rao',
  updated_at: '2026-11-20T10:30:00.000Z',
  ...over,
});

export const overview = (over: Partial<AccessOverview> = {}): AccessOverview => ({
  permissions: ['simulator.view', 'simulator.launch', 'simulator.production.mutate', 'simulator.settings.manage'],
  human_only: ['simulator.production.mutate', 'simulator.settings.manage'],
  roles: [
    role({ role: 'SUPER_ADMIN', permissions: ['simulator.view', 'simulator.launch', 'simulator.production.mutate', 'simulator.settings.manage'], default_permissions: [], locked: true }),
    role({ role: 'TECH_MANAGER', permissions: ['simulator.view'], default_permissions: ['simulator.view', 'simulator.launch'], customized: true }),
    role(),
  ],
  people: [person()],
  ...over,
});

export const logEvent = (over: Partial<LogEvent> = {}): LogEvent => ({
  id: 'ev-1',
  at: '2026-11-21T09:00:00.000Z',
  category: 'SESSION',
  type: 'SESSION_STARTED',
  result: 'OK',
  correlation_id: 'corr-1',
  actor_id: ASHA,
  actor_name: 'Asha Rao',
  actor_kind: 'HUMAN',
  application_key: 'mweb',
  environment: 'STAGING',
  device_name: 'Pixel 9',
  account_id: 'acc-1',
  session_id: 'ses-1',
  recording_id: '',
  project_id: '',
  operation: 'createSimulatorSession',
  duration_ms: 1200,
  error_code: '',
  message: 'Opened',
  data_json: '{"attempt":1}',
  chain_seq: null,
  ...over,
});

export const settings = (over: Partial<Settings> = {}): Settings => ({
  emergency_stop: false,
  limits: { max_sessions: 2, max_sessions_per_user: 1, max_session_minutes: 60, idle_minutes: 10, max_recording_minutes: 15, max_renders_per_user: 3 },
  recording: { default_fps: 30, raw_retention_days: 30, mask_personal_text: true, privacy_selectors: ['.secret'] },
  retention: { activity_days: 90, security_days: 365 },
  production: { enabled: false },
  automation: { ai_enabled: true, max_ai_steps_per_session: 500 },
  publishing: { learnings_enabled: true, social_enabled: true, separate_approver: true },
  video: { generation_enabled: true, brand_color: '#F82C2E', intro_title: 'Duncit', outro_title: 'duncit.com' },
  resource_hosts: ['ik.imagekit.io', 'fonts.googleapis.com'],
  updated_by_name: 'Asha Rao',
  updated_at: '2026-11-21T09:00:00.000Z',
  ...over,
});

export const application = (over: Partial<ApplicationRow> = {}): ApplicationRow => ({
  id: 'app-1',
  key: 'mweb',
  name: 'Duncit',
  kind: 'APP',
  environment: 'STAGING',
  base_url: 'https://staging.duncit.com',
  login_path: '/login',
  storage_key: 'token',
  graphql_url: 'https://staging.server.duncit.com/graphql',
  auth_types: ['EMAIL_PASSWORD', 'GUEST'],
  allowed_roles: ['TESTS_MANAGER'],
  navigation_hosts: ['staging.duncit.com'],
  resource_hosts: ['ik.imagekit.io'],
  privacy_selectors: ['.phone'],
  device_categories: ['PHONE'],
  recording_allowed: true,
  ai_allowed: true,
  enabled: true,
  notes: '',
  health_status: 'UP',
  health_code: 200,
  health_ms: 80,
  health_checked_at: null,
  updated_at: '2026-11-21T09:00:00.000Z',
  ...over,
});
