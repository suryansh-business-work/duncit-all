import type { GraphQLContext } from '@context';
import { MCP_CLIENT_APP } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { SimulatorAccessGrantModel } from '../../access/simulatorAccess.model';
import { simulatorPublicationService } from '../../publish/simulatorPublication.service';
import { simulatorRecordingService } from '../../recordings/simulatorRecording.service';
import * as recordingStore from '../../recordings/simulatorRecording.store';
import { simulatorRenderService } from '../../renders/simulatorRender.service';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { SIMULATOR_PERMISSIONS, type SimulatorPermission } from '../../simulator.constants';
import { simulatorStudioResolvers } from '../../simulatorStudio.resolver';
import { simulatorNarrationService } from '../../studio/simulatorNarration';
import { simulatorProjectService } from '../../studio/simulatorProject.service';
import * as projectStore from '../../studio/simulatorProject.store';
import { events, newId, refusal } from '../support/simulator.studio-support';

jest.mock('../../recordings/simulatorRecording.store', () => ({ ...jest.requireActual('../../recordings/simulatorRecording.store'), recordingsTable: jest.fn() }));
jest.mock('../../studio/simulatorProject.store', () => ({ ...jest.requireActual('../../studio/simulatorProject.store'), projectsTable: jest.fn() }));

type Resolver = (parent: unknown, args: Record<string, unknown>, ctx: GraphQLContext) => Promise<unknown>;
const resolvers: Record<string, Resolver> = { ...(simulatorStudioResolvers.Query as unknown as Record<string, Resolver>), ...(simulatorStudioResolvers.Mutation as unknown as Record<string, Resolver>) };

const userId = newId();
const contextOf = (over: Record<string, unknown>) => ({ user: null, ...over }) as unknown as GraphQLContext;
const user = { id: userId, email: 'p@duncit.com', roles: ['USER'] };
const asUser = () => contextOf({ user });
const viaMcp = () => contextOf({ user, client: { app: MCP_CLIENT_APP } });
const grant = (permissions: readonly SimulatorPermission[]) =>
  SimulatorAccessGrantModel.updateOne({ subject_type: 'USER', subject: userId }, { $set: { permissions: [...permissions] } }, { upsert: true });

const ID = newId();
const INPUT = { some: 'input' };
const query = { page: 2 };
const VIEW = 'simulator.recordings.view';
const RECORD = 'simulator.recordings.create';
const EDIT = 'simulator.video.edit';
const GENERATE = 'simulator.video.generate';
const RENDER = 'simulator.video.render';
const PUBLISH = 'simulator.video.publish';

/** Operation, the permission it needs, what it is called with, what it calls, and the arguments before the actor. */
type Row = [string, SimulatorPermission, Record<string, unknown>, object, string, unknown[]];

const ROWS: Row[] = [
  ['simulatorRecording', VIEW, { id: ID }, simulatorRecordingService, 'get', [ID]],
  ['simulatorRecordingsTable', VIEW, { query }, recordingStore, 'recordingsTable', [query]],
  ['simulatorVideoProject', EDIT, { id: ID }, simulatorProjectService, 'get', [ID]],
  ['simulatorVideoProjectsTable', EDIT, { query }, projectStore, 'projectsTable', [query]],
  ['simulatorVideoVersions', EDIT, { id: ID }, simulatorProjectService, 'versions', [ID]],
  ['simulatorVideoEstimate', EDIT, { id: ID }, simulatorNarrationService, 'estimate', [ID]],
  ['simulatorRender', EDIT, { id: ID }, simulatorRenderService, 'get', [ID]],
  ['simulatorRendersTable', EDIT, { query }, simulatorRenderService, 'table', [query]],
  ['simulatorPublication', EDIT, { id: ID }, simulatorPublicationService, 'get', [ID]],
  ['simulatorPublicationsTable', EDIT, { query }, simulatorPublicationService, 'table', [query]],
  ['simulatorPublishReadiness', EDIT, { id: ID }, simulatorPublicationService, 'check', [ID]],
  ['simulatorPublishTopics', EDIT, {}, simulatorPublicationService, 'topics', []],
  ['startSimulatorRecording', RECORD, { session_id: ID, input: INPUT }, simulatorRecordingService, 'start', [ID, INPUT]],
  ['pauseSimulatorRecording', RECORD, { session_id: ID }, simulatorRecordingService, 'pause', [ID]],
  ['resumeSimulatorRecording', RECORD, { session_id: ID }, simulatorRecordingService, 'resume', [ID]],
  ['addSimulatorRecordingMarker', RECORD, { session_id: ID, label: 'Go' }, simulatorRecordingService, 'marker', [ID, { label: 'Go' }]],
  ['stopSimulatorRecording', RECORD, { session_id: ID }, simulatorRecordingService, 'stop', [ID]],
  ['restartSimulatorRecording', RECORD, { session_id: ID }, simulatorRecordingService, 'restart', [ID]],
  ['updateSimulatorRecording', RECORD, { id: ID, input: INPUT }, simulatorRecordingService, 'update', [ID, INPUT]],
  ['reviewSimulatorRecording', PUBLISH, { id: ID, input: INPUT }, simulatorRecordingService, 'review', [ID, INPUT]],
  ['addSimulatorVoiceNote', RECORD, { id: ID, input: INPUT }, simulatorRecordingService, 'addVoiceNote', [ID, INPUT]],
  ['downloadSimulatorRecording', 'simulator.recordings.download', { id: ID }, simulatorRecordingService, 'download', [ID]],
  ['deleteSimulatorRecording', 'simulator.recordings.delete', { id: ID }, simulatorRecordingService, 'remove', [ID]],
  ['createSimulatorVideoProject', EDIT, { input: INPUT }, simulatorProjectService, 'create', [INPUT]],
  ['updateSimulatorVideoProject', EDIT, { id: ID, input: INPUT }, simulatorProjectService, 'update', [ID, INPUT]],
  ['saveSimulatorTimeline', EDIT, { id: ID, input: INPUT }, simulatorProjectService, 'saveTimeline', [ID, INPUT]],
  ['updateSimulatorTimeline', EDIT, { id: ID, parts_json: '{}', note: 'Why' }, simulatorProjectService, 'patchTimeline', [ID, '{}', 'Why']],
  ['autoEditSimulatorVideo', EDIT, { id: ID, input: INPUT }, simulatorProjectService, 'autoEdit', [ID, INPUT]],
  ['addSimulatorVideoRecording', EDIT, { id: ID, recording_id: ID }, simulatorProjectService, 'addRecording', [ID, ID]],
  ['addSimulatorVideoAsset', EDIT, { id: ID, input: INPUT }, simulatorProjectService, 'addAsset', [ID, INPUT]],
  ['restoreSimulatorVideo', EDIT, { id: ID, revision: 3 }, simulatorProjectService, 'restore', [ID, 3]],
  ['generateSimulatorVideoScript', GENERATE, { id: ID, input: INPUT }, simulatorNarrationService, 'writeScript', [ID, INPUT]],
  ['saveSimulatorVideoScript', EDIT, { id: ID, input: INPUT }, simulatorNarrationService, 'saveScript', [ID, INPUT]],
  ['generateSimulatorNarration', GENERATE, { id: ID, voice: 'anushka' }, simulatorNarrationService, 'narrate', [ID, { voice: 'anushka' }]],
  ['translateSimulatorSubtitles', GENERATE, { id: ID, language: 'hi' }, simulatorNarrationService, 'translateCaptions', [ID, 'hi']],
  ['renderSimulatorVideo', RENDER, { id: ID, input: INPUT }, simulatorRenderService, 'request', [ID, INPUT]],
  ['cancelSimulatorRender', RENDER, { id: ID }, simulatorRenderService, 'cancel', [ID]],
  ['retrySimulatorRender', RENDER, { id: ID }, simulatorRenderService, 'retry', [ID]],
  ['createSimulatorPublication', EDIT, { input: INPUT }, simulatorPublicationService, 'create', [INPUT]],
  ['submitSimulatorPublication', EDIT, { id: ID }, simulatorPublicationService, 'submit', [ID]],
  ['reviewSimulatorPublication', PUBLISH, { id: ID, input: INPUT }, simulatorPublicationService, 'review', [ID, INPUT]],
  ['publishSimulatorVideo', PUBLISH, { id: ID }, simulatorPublicationService, 'publish', [ID]],
  ['unpublishSimulatorVideo', PUBLISH, { id: ID }, simulatorPublicationService, 'unpublish', [ID]],
];

beforeEach(() => clearSimulatorSettings());
afterEach(() => jest.restoreAllMocks());

/** The two tables are functions of their module, mocked above; the rest are methods to spy on. */
function watch(owner: object, method: string): jest.Mock | jest.SpyInstance {
  const methods = owner as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const work = jest.isMockFunction(methods[method]) ? (methods[method] as jest.Mock) : jest.spyOn(methods, method);
  return work.mockResolvedValue('answer');
}

it('covers every operation there is', () => {
  expect(ROWS.map(([name]) => name).sort()).toEqual(Object.keys(resolvers).sort());
});

describe.each(ROWS)('%s', (name, permission, args, owner, method, expected) => {
  it(`needs ${permission}, and is asked for the caller`, async () => {
    const work = watch(owner, method);
    await grant(SIMULATOR_PERMISSIONS.filter((held) => held !== permission));
    expect(await refusal(resolvers[name](null, args, asUser()))).toMatchObject({ code: 'FORBIDDEN' });
    expect(work).not.toHaveBeenCalled();
    expect((await events({ type: 'PERMISSION_DENIED' }))[0]).toMatchObject({ operation: name, message: permission, actor_id: userId });
    await grant([permission]);
    expect(await resolvers[name](null, args, asUser())).toBe('answer');
    const [given] = work.mock.calls;
    expect(given.slice(0, expected.length)).toEqual(expected);
    if (method !== 'topics') expect(given[expected.length]).toMatchObject({ id: userId, kind: 'HUMAN' });
  });

  it('is refused to somebody who is not signed in', async () => {
    const work = watch(owner, method);
    await expect(resolvers[name](null, args, contextOf({}))).rejects.toThrow();
    expect(work).not.toHaveBeenCalled();
  });
});

describe('an AI', () => {
  it('is known as one, needs the MCP permission, and may not delete a recording', async () => {
    const work = watch(simulatorRenderService, 'get');
    await grant([EDIT]);
    expect(await refusal(resolvers.simulatorRender(null, { id: ID }, viaMcp()))).toMatchObject({ code: 'FORBIDDEN' });
    await grant(SIMULATOR_PERMISSIONS);
    await resolvers.simulatorRender(null, { id: ID }, viaMcp());
    expect(work).toHaveBeenCalledTimes(1);
    expect(work.mock.calls[0][1]).toMatchObject({ kind: 'AI' });
    expect((await events({ category: 'MCP' }))[0]).toMatchObject({ type: 'TOOL_CALL', operation: 'simulatorRender', actor_kind: 'AI' });
    const remove = watch(simulatorRecordingService, 'remove');
    expect(await refusal(resolvers.deleteSimulatorRecording(null, { id: ID }, viaMcp()))).toMatchObject({ code: 'FORBIDDEN' });
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('what may be left out', () => {
  beforeEach(() => grant(SIMULATOR_PERMISSIONS));

  it.each([
    ['startSimulatorRecording', { session_id: ID }, simulatorRecordingService, 'start', [ID, {}]],
    ['renderSimulatorVideo', { id: ID, input: null }, simulatorRenderService, 'request', [ID, {}]],
    ['updateSimulatorTimeline', { id: ID, parts_json: '{}', note: null }, simulatorProjectService, 'patchTimeline', [ID, '{}', '']],
    ['generateSimulatorNarration', { id: ID }, simulatorNarrationService, 'narrate', [ID, { voice: '' }]],
  ] as const)('%s has a default', async (name, args, owner, method, expected) => {
    const work = watch(owner, method);
    await resolvers[name](null, args, asUser());
    expect(work.mock.calls[0].slice(0, expected.length)).toEqual(expected);
  });

  it('is never the language of a translation', async () => {
    const work = watch(simulatorNarrationService, 'translateCaptions');
    expect(await refusal(resolvers.translateSimulatorSubtitles(null, { id: ID, language: 'fr' }, asUser()))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'language' });
    expect(work).not.toHaveBeenCalled();
  });
});
