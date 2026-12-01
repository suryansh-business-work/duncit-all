import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';

vi.mock('@remotion/player', async () => (await import('../mocks/simulator-player.mock')).playerModule());
vi.mock('../../src/pages/app-web-simulator/composition/SimulatorVideo', () => ({ SimulatorVideo: () => null }));

import type { Timeline } from '../../src/pages/app-web-simulator/composition/timeline';
import VideoEditorPage from '../../src/pages/app-web-simulator/editor/studio';
import { fakeServer, pick, refuse, renderSimulator, type Answer } from '../mocks/simulator.mock';
import { fakePlayer, stage } from '../mocks/simulator-player.mock';
import { clip, fullTimeline, projectOf, text, timelineOf } from '../mocks/simulator-editor.mock';

/** The server's project, with the types a cache needs. */
const answered = (timeline: Timeline = fullTimeline(), over: Parameters<typeof projectOf>[1] = {}) => {
  const project = projectOf(timeline, over);
  return {
    __typename: 'SimulatorProject',
    ...project,
    recordings: project.recordings.map((entry) => ({
      __typename: 'SimulatorProjectRecording',
      ...entry,
      interactions: entry.interactions.map((press) => ({ __typename: 'SimulatorProjectInteraction', ...press })),
    })),
    assets: project.assets.map((entry) => ({ __typename: 'SimulatorProjectAsset', ...entry })),
  };
};

const SAVE = 'TechSimulatorSaveTimeline';

const saver: Answer = ({ input }) => ({ saveSimulatorTimeline: { __typename: 'SimulatorProject', id: 'p1', revision: input.revision + 1, timeline_json: input.timeline_json } });

const page = (name: string, rows: object[]) => ({ [name]: { __typename: 'Page', rows, total: rows.length } });

const version = (revision: number, note: string) => ({ __typename: 'SimulatorProjectVersion', revision, note, saved_by_name: 'Meera Iyer', created_at: '2026-12-01T08:00:00.000Z' });

function open(answers: Record<string, Answer> = {}) {
  const server = fakeServer({
    TechSimulatorVideo: { simulatorVideoProject: answered() },
    [SAVE]: saver,
    TechSimulatorRemotionLicense: { publicClientConfig: { __typename: 'PublicClientConfig', remotion_license_key: 'key' } },
    TechSimulatorVideoEstimate: { simulatorVideoEstimate: { __typename: 'SimulatorVideoEstimate', video_seconds: 6, render_minutes: 2, output_mb: 4 } },
    TechSimulatorPickRecordingsTable: page('simulatorRecordingsTable', []),
    TechSimulatorPickUploadsTable: page('uploadedFilesTable', []),
    TechSimulatorVideoVersions: { simulatorVideoVersions: [version(3, ''), version(2, 'AUTO_EDIT'), version(1, '')] },
    ...answers,
  });
  renderSimulator(<VideoEditorPage />, server, { path: '/editor/:id', at: '/editor/p1' });
  return server;
}

const ready = () => screen.findByTestId('simulator-studio');
const tool = (name: string) => screen.getByRole('button', { name });
const saveState = () => screen.getByTestId('simulator-save-state');
const blocks = () => screen.queryAllByTestId(/^simulator-block-[a-z]+-[a-z0-9]+$/).map((element) => element.dataset.testid?.replace('simulator-block-', ''));
const sent = (server: ReturnType<typeof open>) => JSON.parse(server.calls(SAVE).at(-1)?.input.timeline_json ?? '{}') as Timeline;
const agree = async (button: string) => {
  const dialogs = await screen.findAllByRole('dialog');
  fireEvent.click(within(dialogs[dialogs.length - 1]).getByRole('button', { name: button }));
};

beforeEach(() => {
  stage.current = fakePlayer();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
});

describe('opening a video', () => {
  it('shows its name, length, size, player and everything on its timeline', async () => {
    open();
    await ready();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in tutorial' })).toBeInTheDocument();
    expect(screen.getByText('0:06, 1080 × 1920')).toBeInTheDocument();
    expect(saveState()).toHaveTextContent('Saved');
    const player = screen.getByTestId('player');
    expect(player).toHaveAttribute('data-frames', '180');
    expect(player).toHaveAttribute('data-size', '1080x1920');
    expect(player).toHaveAttribute('data-recordings', '1');
    await waitFor(() => expect(player).toHaveAttribute('data-licence', 'true'));
    expect(blocks()).toHaveLength(10);
    expect(screen.getByRole('link', { name: 'Script and voice' })).toHaveAttribute('href', '/app-web-simulator/generation/p1');
  });

  it('says why when it may not be opened', async () => {
    open({ TechSimulatorVideo: refuse('That video project does not exist.', 'NOT_FOUND') });
    expect(await screen.findByText('That video project does not exist.')).toBeInTheDocument();
  });

  it('says so when its timeline did not arrive whole', async () => {
    open({ TechSimulatorVideo: { simulatorVideoProject: { ...answered(), timeline_json: '{' } } });
    expect(await screen.findByText('This video could not be read')).toBeInTheDocument();
  });

  it('asks for a recording when there is nothing to play, and cannot split', async () => {
    open({ TechSimulatorVideo: { simulatorVideoProject: answered(timelineOf({ clips: [] })) }, TechSimulatorRemotionLicense: { publicClientConfig: null as never } });
    await ready();
    expect(screen.getByText('Nothing on the timeline')).toBeInTheDocument();
    expect(tool('Split at the playhead')).toBeDisabled();
    fireEvent.click(tool('Add text'));
    expect(await screen.findByText(/There is no room for it here/)).toBeInTheDocument();
  });

  it('opens without an address of its own as a video that does not exist', async () => {
    const server = fakeServer({ TechSimulatorVideo: refuse('That video project does not exist.', 'NOT_FOUND') });
    renderSimulator(<VideoEditorPage />, server);
    expect(await screen.findByText('That video project does not exist.')).toBeInTheDocument();
    expect(server.calls('TechSimulatorVideo')).toEqual([{ id: '' }]);
  });
});

describe('the player', () => {
  it('plays, pauses, steps by a frame and shows where it is', async () => {
    open();
    await ready();
    expect(screen.getByTestId('simulator-preview-time')).toHaveTextContent('0:00.0 of 0:06.0');
    fireEvent.click(tool('Play'));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
    stage.current.playTo(45);
    expect(screen.getByTestId('simulator-preview-time')).toHaveTextContent('0:01.5 of 0:06.0');
    stage.current.end();
    expect(tool('Play')).toBeInTheDocument();
    fireEvent.click(tool('Next frame'));
    expect(stage.current.spies.seekTo).toHaveBeenLastCalledWith(46);
    fireEvent.click(tool('Previous frame'));
    expect(stage.current.spies.seekTo).toHaveBeenLastCalledWith(45);
  });
});

describe('editing', () => {
  it('splits at the playhead, joins the parts again and takes it back', async () => {
    const server = open();
    await ready();
    stage.current.playTo(60);
    fireEvent.click(tool('Split at the playhead'));
    expect(blocks()).toContain('clip-c3');
    expect(saveState()).toHaveTextContent('Not saved yet');
    expect(tool('Join with the next part')).toBeDisabled();
    fireEvent.click(screen.getByTestId('simulator-block-clip-c1'));
    fireEvent.click(tool('Join with the next part'));
    expect(blocks()).not.toContain('clip-c3');
    fireEvent.click(tool('Undo'));
    expect(blocks()).toContain('clip-c3');
    fireEvent.click(tool('Redo'));
    expect(blocks()).not.toContain('clip-c3');
    await waitFor(() => expect(saveState()).toHaveTextContent('Saved'), { timeout: 3000 });
    expect(sent(server).clips).toHaveLength(2);
  });

  it.each([
    ['Add text', 'text-t2'],
    ['Add a zoom', 'zoom-z2'],
    ['Add a blur', 'blur-b2'],
    ['Add a caption', 'caption-1'],
    ['Add a marker', 'marker-1'],
  ])('%s puts it at the playhead and shows its settings', async (name, id) => {
    open();
    await ready();
    stage.current.playTo(90);
    fireEvent.click(screen.getByRole('tab', { name: 'Brand' }));
    fireEvent.click(tool(name));
    expect(screen.getByTestId(`simulator-block-${id}`)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tab', { name: 'Selected' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('simulator-item-form')).toBeInTheDocument();
  });

  it('deletes what is selected and keeps the keys working', async () => {
    open();
    await ready();
    const remove = tool('Delete what is selected');
    expect(remove).toBeDisabled();
    fireEvent.keyDown(screen.getByTestId('simulator-studio'), { key: 'Delete' });
    expect(blocks()).toHaveLength(10);
    fireEvent.click(screen.getByTestId('simulator-block-text-t1'));
    fireEvent.keyDown(screen.getByTestId('simulator-block-text-t1'), { key: 'Delete' });
    expect(blocks()).not.toContain('text-t1');
    expect(screen.getByTestId('simulator-studio')).toHaveFocus();
    fireEvent.keyDown(screen.getByTestId('simulator-studio'), { key: 'z', ctrlKey: true });
    expect(blocks()).toContain('text-t1');
  });

  it('shows the timeline closer and turns snapping off', async () => {
    open();
    await ready();
    const width = () => getComputedStyle(screen.getByTestId('simulator-ruler')).width;
    const before = width();
    fireEvent.change(within(screen.getByRole('toolbar')).getByRole('slider', { name: 'Timeline zoom' }), { target: { value: 120 } });
    expect(width()).not.toBe(before);
    const snap = tool('Snap to edges');
    expect(snap).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(snap);
    expect(snap).toHaveAttribute('aria-pressed', 'false');
  });

  it('writes a setting onto the timeline', async () => {
    const server = open();
    await ready();
    fireEvent.click(screen.getByTestId('simulator-block-text-t1'));
    fireEvent.change(screen.getByLabelText('Words'), { target: { value: 'Tap Sign in' } });
    await waitFor(() => expect(server.calls(SAVE)).toHaveLength(1), { timeout: 3000 });
    expect(sent(server).texts[0].text).toBe('Tap Sign in');
  });
});

describe('a save that does not work', () => {
  it('offers to try again', async () => {
    const server = open({ [SAVE]: refuse('The server is busy.', 'SERVICE_UNAVAILABLE') });
    await ready();
    fireEvent.click(tool('Add a marker'));
    fireEvent.click(await screen.findByRole('button', { name: 'Save again' }, { timeout: 3000 }));
    server.answers[SAVE] = saver;
    fireEvent.click(await screen.findByRole('button', { name: 'Save again' }));
    await waitFor(() => expect(saveState()).toHaveTextContent('Saved'));
    expect(screen.queryByRole('button', { name: 'Save again' })).not.toBeInTheDocument();
  });

  it('because of somebody else’s offers to reload, and reloading starts from what the server has', async () => {
    const server = open({ [SAVE]: refuse('This video was changed somewhere else.', 'STALE_REVISION') });
    await ready();
    fireEvent.click(tool('Add a marker'));
    const reload = await screen.findByRole('button', { name: 'Reload' }, { timeout: 3000 });
    expect(saveState()).toHaveTextContent('Changed somewhere else');
    server.answers.TechSimulatorVideo = { simulatorVideoProject: answered(timelineOf({ texts: [text({ id: 'theirs' })] }), { revision: 9 }) };
    server.answers[SAVE] = saver;
    fireEvent.click(reload);
    await waitFor(() => expect(blocks()).toContain('text-theirs'));
    expect(blocks()).not.toContain('marker-1');
    expect(saveState()).toHaveTextContent('Saved');
    fireEvent.click(tool('Add a marker'));
    await waitFor(() => expect(server.calls(SAVE).at(-1)?.input.revision).toBe(9), { timeout: 3000 });
  });

  it('keeps the warning when reloading fails', async () => {
    const server = open({ [SAVE]: refuse('This video was changed somewhere else.', 'STALE_REVISION') });
    await ready();
    fireEvent.click(tool('Add a marker'));
    const reload = await screen.findByRole('button', { name: 'Reload' }, { timeout: 3000 });
    server.answers.TechSimulatorVideo = refuse('The server is busy.', 'SERVICE_UNAVAILABLE');
    fireEvent.click(reload);
    expect((await screen.findAllByText('The server is busy.')).length).toBeGreaterThan(0);
  });
});

describe('leaving', () => {
  it('asks first while an edit is not saved, and stays or leaves', async () => {
    open();
    await ready();
    fireEvent.click(tool('Add a marker'));
    const back = screen.getByRole('link', { name: 'Back to videos' });
    fireEvent.click(back);
    await agree('Stay');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('where')).toHaveTextContent('/editor/p1');
    fireEvent.click(tool('Add text'));
    fireEvent.click(back);
    await agree('Leave');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/editor'));
  });

  it('does not ask when everything is saved', async () => {
    open();
    await ready();
    fireEvent.click(screen.getByRole('link', { name: 'Back to videos' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/app-web-simulator/editor'));
  });
});

describe('editing automatically', () => {
  const AUTO = 'TechSimulatorAutoEdit';
  const changed: Answer = { autoEditSimulatorVideo: answered(timelineOf({ clips: [clip({ id: 'cut' })] }), { revision: 4 }) };

  it('asks what to do and whether to, then shows what the server cut', async () => {
    const server = open({ [AUTO]: changed });
    await ready();
    fireEvent.click(screen.getByTestId('simulator-block-text-t1'));
    fireEvent.click(tool('Edit automatically'));
    fireEvent.click(await screen.findByLabelText('Add chapter titles'));
    fireEvent.click(screen.getByTestId('simulator-auto-edit-run'));
    expect(await screen.findByText('Replace the cuts on the timeline?')).toBeInTheDocument();
    await agree('Edit');
    await waitFor(() => expect(blocks()).toEqual(['clip-cut']));
    expect(server.calls(AUTO)).toEqual([{ id: 'p1', input: { remove_idle: true, zoom_on_actions: true, chapters: false } }]);
    expect(await screen.findByText('The video was edited. Undo takes it back.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('simulator-auto-edit-run')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(blocks()).toHaveLength(10);
  });

  it('does nothing when it is refused by the person, and says why when by the server', async () => {
    const server = open({ [AUTO]: refuse('The recording of this video is gone.') });
    await ready();
    fireEvent.click(tool('Edit automatically'));
    fireEvent.click(await screen.findByTestId('simulator-auto-edit-run'));
    await screen.findByText('Replace the cuts on the timeline?');
    await agree('Cancel');
    expect(server.calls(AUTO)).toEqual([]);
    await waitFor(() => expect(screen.queryByText('Replace the cuts on the timeline?')).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId('simulator-auto-edit-run'));
    await screen.findByText('Replace the cuts on the timeline?');
    await agree('Edit');
    expect(await screen.findByText('The recording of this video is gone.')).toBeInTheDocument();
    expect(screen.getByTestId('simulator-auto-edit-run')).toBeInTheDocument();
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Edit automatically' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('simulator-auto-edit-run')).not.toBeInTheDocument());
  });
});

describe('versions', () => {
  const RESTORE = 'TechSimulatorRestoreVideo';

  it('lists them, and puts one back once agreed', async () => {
    const server = open({ [RESTORE]: { restoreSimulatorVideo: answered(timelineOf(), { revision: 4 }) } });
    await ready();
    fireEvent.click(tool('Versions'));
    expect(await screen.findByText('Version 2: Automatic edit')).toBeInTheDocument();
    expect(tool('Restore version 3')).toBeDisabled();
    fireEvent.click(tool('Restore version 1'));
    expect(await screen.findByText('Restore this version?')).toBeInTheDocument();
    await agree('Restore');
    await waitFor(() => expect(blocks()).toEqual(['clip-c1', 'clip-c2']));
    expect(server.calls(RESTORE)).toEqual([{ id: 'p1', revision: 1 }]);
    await waitFor(() => expect(screen.queryByText('Version 2: Automatic edit')).not.toBeInTheDocument());
  });

  it('stays open when it is not agreed, and closes by its button', async () => {
    const server = open();
    await ready();
    fireEvent.click(tool('Versions'));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore version 2' }));
    await screen.findByText('Restore this version?');
    await agree('Cancel');
    expect(server.calls(RESTORE)).toEqual([]);
    expect(screen.getByText('Version 2: Automatic edit')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Restore this version?')).not.toBeInTheDocument());
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('Version 2: Automatic edit')).not.toBeInTheDocument());
  });

  it('says when there are none, or why they cannot be shown', async () => {
    const server = open({ TechSimulatorVideoVersions: { simulatorVideoVersions: [] } });
    await ready();
    fireEvent.click(tool('Versions'));
    expect(await screen.findByText('No versions yet.')).toBeInTheDocument();
    fireEvent.click(tool('Close'));
    await waitFor(() => expect(screen.queryByText('No versions yet.')).not.toBeInTheDocument());
    server.answers.TechSimulatorVideoVersions = refuse('You may not see versions.', 'FORBIDDEN');
    fireEvent.click(tool('Versions'));
    expect(await screen.findByText('You may not see versions.')).toBeInTheDocument();
  });
});

describe('adding a recording', () => {
  const ADD = 'TechSimulatorAddRecording';
  const row = { __typename: 'SimulatorRecording', id: 'r2', title: 'Join a pod', application_name: 'Duncit mWeb', environment: 'STAGING', duration_ms: 3000, privacy_status: 'APPROVED', created_at: '2026-12-01T08:00:00.000Z' };
  const second = { id: 'r2', title: 'Join a pod', duration_ms: 3000, width: 390, height: 844, url: 'https://server.duncit.com/simulator/media/r2', interactions: [] };

  it('puts one of the video’s own on the timeline again, after the selected clip', async () => {
    open();
    await ready();
    fireEvent.click(screen.getByTestId('simulator-block-clip-c1'));
    fireEvent.click(tool('Add a recording'));
    fireEvent.click(await screen.findByTestId('simulator-in-video-r1'));
    expect(blocks().slice(0, 3)).toEqual(['clip-c1', 'clip-c3', 'clip-c2']);
    await waitFor(() => expect(screen.queryByTestId('simulator-in-video-r1')).not.toBeInTheDocument());
  });

  it('brings another into the video and places it', async () => {
    const server = open({
      TechSimulatorPickRecordingsTable: page('simulatorRecordingsTable', [row]),
      [ADD]: { addSimulatorVideoRecording: answered(fullTimeline(), { revision: 4, recordings: [...projectOf().recordings, second] }) },
    });
    await ready();
    fireEvent.click(tool('Add a recording'));
    fireEvent.click(await screen.findByTestId('simulator-pick-r2'));
    await waitFor(() => expect(blocks()).toContain('clip-c3'));
    expect(server.calls(ADD)).toEqual([{ id: 'p1', recording_id: 'r2' }]);
    await waitFor(() => expect(server.calls(SAVE)).toHaveLength(1), { timeout: 3000 });
    expect(server.calls(SAVE)[0].input.revision).toBe(4);
    expect(sent(server).clips.at(-1)).toEqual(clip({ id: 'c3', recording_id: 'r2', end_ms: 3000 }));
  });

  it('says why when the server refuses', async () => {
    open({ TechSimulatorPickRecordingsTable: page('simulatorRecordingsTable', [row]), [ADD]: refuse('The recording is not ready.') });
    await ready();
    fireEvent.click(tool('Add a recording'));
    fireEvent.click(await screen.findByTestId('simulator-pick-r2'));
    expect(await screen.findByText('The recording is not ready.')).toBeInTheDocument();
    expect(screen.getByTestId('simulator-pick-r2')).toBeInTheDocument();
  });
});

describe('adding a sound or a picture', () => {
  const ADD = 'TechSimulatorAddAsset';
  const file = { __typename: 'UploadedFile', id: 'f1', file_name: 'theme.mp3', mime_type: 'audio/mpeg', size_bytes: 1_572_864, created_at: '2026-12-01T08:00:00.000Z' };
  const added = (kind: string) => ({ addSimulatorVideoAsset: answered(fullTimeline(), { revision: 4, assets: [...projectOf().assets, { id: 'new', kind, name: 'theme.mp3', duration_ms: 4000, url: 'https://server.duncit.com/simulator/media/new' }] }) });

  it('copies one from Uploads and places it, as long as it is', async () => {
    const server = open({ TechSimulatorPickUploadsTable: page('uploadedFilesTable', [file]), [ADD]: added('MUSIC') });
    await ready();
    fireEvent.click(tool('Add music'));
    fireEvent.click(await screen.findByTestId('simulator-pick-f1'));
    await waitFor(() => expect(blocks()).toContain('audio-a3'));
    expect(server.calls(ADD)).toEqual([{ id: 'p1', input: { media_id: 'f1', kind: 'MUSIC' } }]);
    const { filters } = server.calls('TechSimulatorPickUploadsTable')[0].query;
    expect(filters).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'kind', value: 'AUDIO' }), expect.objectContaining({ field: 'visibility', value: 'PUBLIC' })]));
    await waitFor(() => expect(sent(server).audio?.at(-1)).toMatchObject({ kind: 'MUSIC', duration_ms: 4000 }), { timeout: 3000 });
  });

  it.each([
    ['Add a voice', 'voice', 'audio-a3'],
    ['Add music', 'song', 'audio-a3'],
    ['Add a picture', 'logo', 'image-i2'],
  ])('%s puts one of the video’s own on the timeline again', async (name, id, block) => {
    open();
    await ready();
    fireEvent.click(tool(name));
    fireEvent.click(await screen.findByTestId(`simulator-in-video-${id}`));
    expect(screen.getByTestId(`simulator-block-${block}`)).toHaveAttribute('aria-pressed', 'true');
  });

  it('says why when the server refuses', async () => {
    open({ TechSimulatorPickUploadsTable: page('uploadedFilesTable', [{ ...file, mime_type: 'image/png' }]), [ADD]: refuse('Pick a picture.', 'BAD_USER_INPUT') });
    await ready();
    fireEvent.click(tool('Add a picture'));
    fireEvent.click(await screen.findByTestId('simulator-pick-f1'));
    expect(await screen.findByText('Pick a picture.')).toBeInTheDocument();
    expect(screen.getByTestId('simulator-pick-f1')).toBeInTheDocument();
  });

  it('shows no list of the video’s own when it has none', async () => {
    open({ TechSimulatorVideo: { simulatorVideoProject: answered(timelineOf(), { assets: [] }) } });
    await ready();
    fireEvent.click(tool('Add a voice'));
    expect(await screen.findByRole('dialog', { name: 'Add a voice' })).toBeInTheDocument();
    expect(screen.queryByText('Already in this video')).not.toBeInTheDocument();
  });
});

describe('rendering', () => {
  const RENDER = 'TechSimulatorRenderVideo';
  const queued: Answer = { renderSimulatorVideo: { __typename: 'SimulatorRender', id: 'x1', status: 'QUEUED' } };

  it('says what it would take, queues it once and links to the queue', async () => {
    const server = open({ [RENDER]: queued });
    await ready();
    fireEvent.click(tool('Render'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Render the video' }));
    expect(await dialog.findByText('2 min')).toBeInTheDocument();
    expect(dialog.getByText('4 MB')).toBeInTheDocument();
    await pick('Quality', 'High');
    fireEvent.click(dialog.getByTestId('simulator-render-run'));
    expect(await dialog.findByText('The render is in the queue.')).toBeInTheDocument();
    expect(server.calls(RENDER)).toEqual([{ id: 'p1', input: { quality: 'HIGH' } }]);
    expect(dialog.getByTestId('simulator-render-run')).toBeDisabled();
    expect(dialog.getByRole('link', { name: 'Open the queue' })).toHaveAttribute('href', '/app-web-simulator/renders');
  });

  it('saves what is waiting first, and counts only what is saved', async () => {
    const server = open({ [RENDER]: queued });
    await ready();
    fireEvent.click(tool('Add a marker'));
    fireEvent.click(tool('Render'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Render the video' }));
    expect(dialog.queryByText('2 min')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByTestId('simulator-render-run'));
    expect(await dialog.findByText('The render is in the queue.')).toBeInTheDocument();
    expect(server.calls(SAVE)).toHaveLength(1);
    expect(await dialog.findByText('2 min')).toBeInTheDocument();
  });

  it('does not render what could not be saved, and says why when the server refuses', async () => {
    const server = open({ [SAVE]: refuse('The server is busy.', 'SERVICE_UNAVAILABLE'), [RENDER]: refuse('Too many renders are waiting.') });
    await ready();
    fireEvent.click(tool('Add a marker'));
    fireEvent.click(tool('Render'));
    fireEvent.click(await screen.findByTestId('simulator-render-run'));
    expect(await screen.findByText('The server is busy.')).toBeInTheDocument();
    expect(server.calls(RENDER)).toEqual([]);
    server.answers[SAVE] = saver;
    await waitFor(() => expect(screen.getByTestId('simulator-render-run')).toBeEnabled());
    fireEvent.click(screen.getByTestId('simulator-render-run'));
    expect(await screen.findByText('Too many renders are waiting.')).toBeInTheDocument();
    expect(screen.queryByText('The render is in the queue.')).not.toBeInTheDocument();
  });

  it('has nothing to render on an empty timeline, and shows when the estimate failed', async () => {
    open({ TechSimulatorVideo: { simulatorVideoProject: answered(timelineOf({ clips: [] })) }, TechSimulatorVideoEstimate: refuse('No estimate.', 'NOT_FOUND') });
    await ready();
    fireEvent.click(tool('Render'));
    expect(await screen.findByText('Put a recording on the timeline first.')).toBeInTheDocument();
    expect(await screen.findByText('No estimate.')).toBeInTheDocument();
    expect(screen.getByTestId('simulator-render-run')).toBeDisabled();
    act(() => fireEvent.click(screen.getByRole('button', { name: 'Close' })));
    await waitFor(() => expect(screen.queryByTestId('simulator-render-run')).not.toBeInTheDocument());
  });
});
