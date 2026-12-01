import { vi } from 'vitest';
import { CombinedGraphQLErrors } from '@apollo/client';
import { fireEvent, screen, within } from '@testing-library/react';
import type { PublicationDetail } from '../../src/pages/app-web-simulator/publishing/queries';
import type { GenerationProject } from '../../src/pages/app-web-simulator/generation/queries';
import type { RecordingDetail } from '../../src/pages/app-web-simulator/recordings/queries';
import type { RenderDetail } from '../../src/pages/app-web-simulator/renders/queries';
import type { ScenarioDetail, ScenarioRow, SessionChoice } from '../../src/pages/app-web-simulator/scenarios/queries';
import type { RunDetail } from '../../src/pages/app-web-simulator/scenarios/runQueries';
import { apolloOpsFactory, ops, resetOps } from './ops';

/**
 * What the simulator studio specs share: the operation-named Apollo stand-in
 * (honouring `skip`, with stable refetch and polling spies), a client whose
 * answers are set by operation name, and one typed record of each kind.
 */

type Doc = { definitions: Array<{ name?: { value: string } }> };
type Asked = { query?: Doc; mutation?: Doc; variables?: Record<string, unknown> };

const nameOf = (doc: Doc): string => doc.definitions[0]?.name?.value ?? '';

export const studio = {
  /** The answers of the Apollo client (tables, checks, uploads), by operation name. */
  answers: {} as Record<string, (variables: Record<string, unknown>) => unknown>,
  refetch: vi.fn(),
  startPolling: vi.fn(),
  stopPolling: vi.fn(),
  /** Every query a page asked for, with its options. */
  asked: vi.fn(),
  client: { query: vi.fn(), mutate: vi.fn() },
};

const answer = async ({ query, mutation, variables }: Asked) => {
  const name = nameOf(query ?? mutation ?? { definitions: [] });
  const reply = studio.answers[name];
  if (!reply) throw new Error(`No answer set for ${name}`);
  return { data: reply(variables ?? {}) };
};

export function resetStudio(permissions: readonly string[] = ALL, over: { is_admin?: boolean; user_id?: string } = {}) {
  resetOps();
  studio.answers = {};
  for (const spy of [studio.refetch, studio.startPolling, studio.stopPolling, studio.asked]) spy.mockReset();
  studio.refetch.mockResolvedValue({});
  studio.client.query.mockReset().mockImplementation(answer);
  studio.client.mutate.mockReset().mockImplementation(answer);
  allow(permissions, over);
}

export function allow(permissions: readonly string[], over: { is_admin?: boolean; user_id?: string } = {}) {
  ops.q.TechMySimulatorAccess = {
    data: { mySimulatorAccess: { user_id: 'me', actor_kind: 'HUMAN', permissions, is_admin: false, ...over } },
  };
}

export const ALL = [
  'simulator.view',
  'simulator.automation.execute',
  'simulator.credentials.view_metadata',
  'simulator.recordings.create',
  'simulator.recordings.view',
  'simulator.recordings.download',
  'simulator.recordings.delete',
  'simulator.video.edit',
  'simulator.video.render',
  'simulator.video.generate',
  'simulator.video.publish',
];

export async function studioApolloFactory(io: () => Promise<typeof import('@apollo/client/react')>) {
  const base = await apolloOpsFactory(io);
  return {
    ...base,
    useApolloClient: () => studio.client,
    useQuery: (doc: Doc, options?: { skip?: boolean; variables?: unknown }) => {
      const tools = { refetch: studio.refetch, startPolling: studio.startPolling, stopPolling: studio.stopPolling };
      if (options?.skip) return { loading: false, ...tools };
      studio.asked(nameOf(doc), options?.variables);
      return { ...base.useQuery(doc), ...tools, ...ops.q[nameOf(doc)] };
    },
  };
}

/** A refusal as the server sends one. */
export const refusal = (message: string, code = 'CONFLICT') =>
  new CombinedGraphQLErrors({ errors: [{ message, extensions: { code } }] });

/** Answers one table. */
export const table = (operation: string, field: string, rows: unknown[]) => {
  studio.answers[operation] = () => ({ [field]: { rows, total: rows.length } });
};

/** How often the client was asked for an operation. */
export const timesAsked = (operation: string): number =>
  studio.client.query.mock.calls.filter(([options]) => nameOf((options as { query: Doc }).query) === operation).length;

/** Picks an option of a MUI select by the labels on screen. */
export async function choose(scope: HTMLElement, label: string | RegExp, option: string) {
  fireEvent.mouseDown(within(scope).getByRole('combobox', { name: label }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
}

export const scenarioRow = (over: Partial<ScenarioRow> = {}): ScenarioRow => ({
  id: 'sc1',
  name: 'Book a pod',
  status: 'ACTIVE',
  application_key: 'mweb',
  environment: 'STAGING',
  role_label: 'Member',
  device_id: 'dev1',
  account_id: 'acc1',
  record: true,
  shared: false,
  version: 3,
  owner_id: 'me',
  owner_name: 'Asha Rao',
  runs: 5,
  passes: 4,
  last_run_at: '2026-11-20T10:30:00.000Z',
  last_run_status: 'PASSED',
  updated_at: '2026-11-21T10:30:00.000Z',
  variables: [
    { key: 'city', value: 'Lucknow', label: 'City' },
    { key: 'query', value: '', label: '' },
  ],
  ...over,
});

export const scenarioDetail = (over: Partial<ScenarioDetail> = {}): ScenarioDetail => ({
  __typename: 'SimulatorScenario',
  id: 'sc1',
  name: 'Book a pod',
  description: 'Finds a pod and books it.',
  status: 'ACTIVE',
  application_key: 'mweb',
  environment: 'STAGING',
  role_label: 'Member',
  device_id: 'dev1',
  account_id: 'acc1',
  preconditions: '',
  expected_result: 'A booking',
  narration: '',
  steps: [
    { __typename: 'SimulatorScenarioStep', action: 'NAVIGATE', target: null, url: '/pods', value: null, chapter: 'Start', optional: null },
    {
      __typename: 'SimulatorScenarioStep',
      action: 'CLICK',
      target: { __typename: 'SimulatorTarget', role: 'button', name: 'Book now', exact: true, nth: 1 },
      optional: true,
    },
  ],
  variables: [{ __typename: 'SimulatorVariable', key: 'city', value: 'Lucknow', label: 'City' }],
  record: false,
  preset: '1080P',
  aspect: 'DEVICE',
  fps: 30,
  max_seconds: 300,
  retries: 0,
  shared: false,
  version: 3,
  owner_id: 'me',
  owner_name: 'Asha Rao',
  ...over,
});

export const sessionChoice = (over: Partial<SessionChoice> = {}): SessionChoice => ({
  id: 'ses1',
  application_key: 'mweb',
  application_name: 'Duncit mWeb',
  environment: 'STAGING',
  device_id: 'dev1',
  device_name: 'Pixel 9',
  created_at: '2026-11-20T10:30:00.000Z',
  ...over,
});

/** What the scenario pages choose from. */
export function offerChoices() {
  ops.q.TechSimulatorScenarioChoices = {
    data: {
      simulatorDevices: [
        { id: 'dev1', name: 'Pixel 9' },
        { id: 'dev2', name: 'iPhone 17' },
      ],
      simulatorApplications: [
        { id: 'a1', key: 'mweb', name: 'Duncit mWeb', environment: 'STAGING' },
        { id: 'a2', key: 'crm', name: 'Duncit CRM', environment: 'PRODUCTION' },
      ],
    },
  };
  ops.q.TechSimulatorScenarioAccounts = {
    data: {
      simulatorAccounts: [
        { id: 'acc1', label: 'Demo member', role_label: 'Member' },
        { id: 'acc2', label: 'Demo host', role_label: '' },
      ],
    },
  };
}

export const runDetail = (over: Partial<RunDetail> = {}): RunDetail => ({
  id: 'run1',
  scenario_id: 'sc1',
  scenario_name: 'Book a pod',
  version: 3,
  session_id: 'ses1',
  recording_id: 'rec1',
  started_by: 'HUMAN',
  status: 'RUNNING',
  total_steps: 4,
  done_steps: 2,
  steps: [
    { index: 0, action: 'NAVIGATE', ok: true, duration_ms: 1200, code: '', message: '', attempts: 1, note: 'Open the list' },
    { index: 1, action: 'CLICK', ok: false, duration_ms: 10_000, code: 'TIMEOUT', message: 'No answer in time', attempts: 2, note: '' },
  ],
  failed_step: -1,
  error_code: '',
  error_message: '',
  started_at: '2026-11-20T10:30:00.000Z',
  finished_at: null,
  ...over,
});

export const recordingDetail = (over: Partial<RecordingDetail> = {}): RecordingDetail => ({
  id: 'rec1',
  title: 'Booking flow',
  owner_id: 'me',
  owner_name: 'Asha Rao',
  session_id: 'ses1',
  application_name: 'Duncit mWeb',
  environment: 'STAGING',
  device_name: 'Pixel 9',
  account_label: 'Demo member',
  status: 'READY',
  preset: '1080P',
  aspect: '9:16',
  width: 1080,
  height: 1920,
  fps: 30,
  native_width: 412,
  native_height: 915,
  upscaled: true,
  duration_ms: 83_400,
  size_bytes: 1_572_864,
  codec: 'h264',
  checksum_sha256: 'abc123',
  url: 'https://server.test/simulator/media/rec1',
  poster_url: 'https://server.test/simulator/media/poster1',
  markers: [{ at_ms: 12_000, label: 'Checkout' }],
  voice_notes: [],
  pause_reason: '',
  error_code: '',
  error_message: '',
  shared: false,
  privacy_status: 'PENDING',
  privacy_note: '',
  privacy_reviewer_name: '',
  privacy_reviewed_at: null,
  retention_until: '2026-12-20T10:30:00.000Z',
  created_at: '2026-11-20T10:30:00.000Z',
  ...over,
});

export const TIMELINE_JSON = JSON.stringify({
  captions: {
    enabled: true,
    style: 'BOX',
    language: 'en',
    cues: [
      { start_ms: 0, end_ms: 1500, text: 'Open the app' },
      { start_ms: 2000, end_ms: 3000, text: 'Pick a pod' },
    ],
  },
});

export const generationProject = (over: Partial<GenerationProject> = {}): GenerationProject => ({
  id: 'vid1',
  name: 'How to book',
  revision: 4,
  duration_ms: 90_000,
  timeline_json: TIMELINE_JSON,
  assets: [
    { id: 'v1', kind: 'VOICE', source: 'NARRATION', name: 'Open the app', duration_ms: 1500, text: 'Open the app', language: 'en', url: 'https://server.test/v1.wav' },
    { id: 'v2', kind: 'VOICE', source: 'UPLOAD', name: 'hello.mp3', duration_ms: 2500, text: '', language: '', url: 'https://server.test/v2.mp3' },
    { id: 'm1', kind: 'MUSIC', source: 'UPLOAD', name: 'beat.mp3', duration_ms: 60_000, text: '', language: '', url: 'https://server.test/m1.mp3' },
  ],
  script: {
    title: 'How to book',
    description: 'Booking in a minute.',
    caption: 'Book in a minute',
    language: 'en',
    lines: [
      { at_ms: 0, text: 'Open the app' },
      { at_ms: 2500, text: 'Pick a pod' },
    ],
  },
  ...over,
});

export const ESTIMATE = {
  video_seconds: 90,
  speech_characters: 420,
  speech_provider: 'Sarvam',
  script_provider: 'OpenAI',
  render_minutes: 5,
  output_mb: 32,
};

export const renderDetail = (over: Partial<RenderDetail> = {}): RenderDetail => ({
  id: 'ren1',
  project_id: 'vid1',
  project_name: 'How to book',
  revision: 4,
  owner_name: 'Asha Rao',
  status: 'COMPLETED',
  progress: 100,
  width: 1080,
  height: 1920,
  fps: 30,
  attempts: 1,
  duration_ms: 90_000,
  size_bytes: 3_145_728,
  codec: 'h264',
  checksum_sha256: 'def456',
  url: 'https://server.test/simulator/media/ren1',
  poster_url: 'https://server.test/simulator/media/renposter',
  subtitles_url: 'https://server.test/simulator/media/subs',
  error_code: '',
  error_message: '',
  created_at: '2026-11-20T10:30:00.000Z',
  started_at: '2026-11-20T10:31:00.000Z',
  finished_at: '2026-11-20T10:36:00.000Z',
  ...over,
});

export const publicationDetail = (over: Partial<PublicationDetail> = {}): PublicationDetail => ({
  id: 'pub1',
  target: 'LEARNINGS',
  status: 'DRAFT',
  render_id: 'ren1',
  project_id: 'vid1',
  title: 'How to book a pod',
  description: 'Booking in a minute.',
  topic: 'bookings',
  language: 'en',
  audience: 'Members',
  application_role: 'Member',
  application_version: '2.4',
  caption: '',
  duration_ms: 90_000,
  version: 1,
  replaces_id: '',
  video_url: '',
  thumbnail_url: '',
  tutorial_id: '',
  social_post_id: '',
  requested_by_name: 'Asha Rao',
  requested_kind: 'HUMAN',
  reviewer_name: '',
  review_note: '',
  reviewed_at: null,
  published_by_name: '',
  published_at: null,
  error_code: '',
  error_message: '',
  created_at: '2026-11-20T10:30:00.000Z',
  ...over,
});
