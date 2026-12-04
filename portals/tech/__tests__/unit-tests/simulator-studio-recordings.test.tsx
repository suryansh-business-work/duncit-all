import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, useLocation } from 'react-router';
import { formatDateTime } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { renderWithProviders } from '../testkit';
import { mutation, ops } from '../mocks/ops';
import { ALL, allow, choose, recordingDetail, refusal, resetStudio, studio, table, timesAsked } from '../mocks/simulator-studio.mock';

const upload = vi.hoisted(() => vi.fn());

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/simulator-studio.mock')).studioApolloFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io));
vi.mock('@duncit/media-picker', async (io) => ({ ...(await io<typeof import('@duncit/media-picker')>()), uploadFileWithTicket: upload }));

import RecordingsPage from '../../src/pages/app-web-simulator/recordings';

const LIST = 'TechSimulatorRecordingsTable';

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
}

const open = (search = '') =>
  renderWithProviders(<p />, {
    initialEntries: [`/list${search}`],
    routes: [
      <Route key="list" path="/list" element={<><RecordingsPage /><Where /></>} />,
      <Route key="rest" path="*" element={<Where />} />,
    ],
  });

const where = () => screen.getByTestId('where').textContent;

/** Opens the drawer of one recording. */
const show = async (over: Parameters<typeof recordingDetail>[0] = {}) => {
  ops.q.TechSimulatorRecording = { data: { simulatorRecording: recordingDetail(over) } };
  const view = open('?recording=rec1');
  await screen.findByRole('heading', { name: 'Recording' });
  return view;
};

const player = () => screen.getByLabelText('Recording Booking flow') as HTMLVideoElement;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  resetStudio();
  upload.mockReset();
  vi.spyOn(logs.portal.tech, 'error').mockImplementation(() => undefined);
  vi.spyOn(logs.portal.tech, 'warn').mockImplementation(() => undefined);
  table(LIST, 'simulatorRecordingsTable', [recordingDetail()]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the recordings', () => {
  it('say what each file is, and open in a drawer', async () => {
    ops.q.TechSimulatorRecording = { data: { simulatorRecording: recordingDetail() } };
    table(LIST, 'simulatorRecordingsTable', [recordingDetail(), recordingDetail({ id: 'rec2', title: 'Shared one', shared: true, upscaled: false })]);
    open();
    const row = within(await screen.findByTestId('tech-simulator-recordings-row-rec1'));
    expect(row.getByText('1080 × 1920')).toBeInTheDocument();
    expect(row.getByText('Enlarged')).toBeInTheDocument();
    expect(row.getByText('1:23')).toBeInTheDocument();
    expect(row.getByText('1.5 MB')).toBeInTheDocument();
    expect(row.getByText('Not reviewed')).toBeInTheDocument();
    expect(row.getByText('No')).toBeInTheDocument();
    const shared = within(screen.getByTestId('tech-simulator-recordings-row-rec2'));
    expect(shared.getByText('Yes')).toBeInTheDocument();
    expect(shared.queryByText('Enlarged')).not.toBeInTheDocument();
    fireEvent.click(row.getByText('Booking flow'));
    expect(await screen.findByRole('heading', { name: 'Recording' })).toBeInTheDocument();
    expect(where()).toContain('recording=rec1');
    press('Close');
    await waitFor(() => expect(where()).not.toContain('recording='));
  });

  it('wait for one that is being read, and say when it cannot be', async () => {
    ops.q.TechSimulatorRecording = { loading: true };
    open('?recording=rec1');
    await screen.findByRole('heading', { name: 'Recording' });
    expect(screen.queryByTestId('query-guard-not-found')).not.toBeInTheDocument();
  });

  it('say when one cannot be read', async () => {
    ops.q.TechSimulatorRecording = { error: refusal('That recording no longer exists.', 'NOT_FOUND') };
    open('?recording=gone');
    expect(await screen.findByText('That recording no longer exists.')).toBeInTheDocument();
  });
});

describe('one recording', () => {
  it('plays, and a chapter moves the player', async () => {
    await show();
    expect(player()).toHaveAttribute('src', 'https://server.test/simulator/media/rec1');
    expect(player()).toHaveAttribute('poster', 'https://server.test/simulator/media/poster1');
    press('Checkout 0:12');
    expect(player().currentTime).toBe(12);
  });

  it('tells the painted size from the size of the file', async () => {
    await show();
    expect(screen.getByText('412 × 915')).toBeInTheDocument();
    expect(screen.getByText('1080p, Portrait 9:16')).toBeInTheDocument();
    expect(screen.getAllByText('Enlarged').length).toBeGreaterThan(0);
    expect(screen.getByText('abc123')).toBeInTheDocument();
    expect(screen.getByText('h264')).toBeInTheDocument();
    expect(screen.getByText(formatDateTime('2026-12-20T10:30:00.000Z'))).toBeInTheDocument();
    expect(studio.startPolling).not.toHaveBeenCalled();
  });

  it('shows a smaller file that is shared as it is', async () => {
    table(LIST, 'simulatorRecordingsTable', []);
    await show({ upscaled: false, shared: true, markers: [] });
    expect(screen.queryByText('Enlarged')).not.toBeInTheDocument();
    expect(screen.queryByText('Chapters')).not.toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
  });

  it('is followed while it is being made, and offers nothing yet', async () => {
    await show({ status: 'PAUSED', url: '', pause_reason: 'PRIVACY_GUARD' });
    expect(screen.getByText('Paused until private fields on the page are covered.')).toBeInTheDocument();
    expect(studio.startPolling).toHaveBeenCalledWith(3000);
    expect(screen.queryByLabelText('Recording Booking flow')).not.toBeInTheDocument();
    expect(screen.queryByText('Privacy review', { selector: 'h6, p' })).not.toBeInTheDocument();
    for (const name of ['Make a video', 'Download', 'Delete']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rename or share' })).toBeInTheDocument();
  });

  it('says why a failed one failed, and lets it be deleted', async () => {
    await show({ status: 'FAILED', url: '', error_code: 'LOST', error_message: 'The worker restarted' });
    expect(screen.getByText('LOST: The worker restarted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('offers only what the person may do', async () => {
    allow(['simulator.recordings.view']);
    await show();
    for (const name of ['Make a video', 'Download', 'Delete', 'Rename or share', 'Record a voice note']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('is changed and deleted only by its owner or an administrator', async () => {
    const view = await show({ owner_id: 'other' });
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename or share' })).not.toBeInTheDocument();
    view.unmount();
    allow(ALL, { is_admin: true });
    await show({ owner_id: 'other' });
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rename or share' })).toBeInTheDocument();
  });
});

describe('renaming and sharing', () => {
  const openEdit = async () => {
    await show();
    press('Rename or share');
    return screen.findByRole('dialog', { name: 'Rename or share' });
  };
  const save = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

  it('saves the new name and reads the list again', async () => {
    const dialog = await openEdit();
    const before = timesAsked(LIST);
    fireEvent.change(within(dialog).getByLabelText(/Title/), { target: { value: ' New name ' } });
    fireEvent.click(within(dialog).getByLabelText('Shared'));
    save(dialog);
    await waitFor(() =>
      expect(mutation('TechSimulatorUpdateRecording')).toHaveBeenCalledWith({ variables: { id: 'rec1', input: { title: 'New name', shared: true } } }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Rename or share' })).not.toBeInTheDocument());
    await waitFor(() => expect(timesAsked(LIST)).toBeGreaterThan(before));
  });

  it('cannot be closed while it is being saved', async () => {
    const pending = Promise.withResolvers<object>();
    ops.mut.TechSimulatorUpdateRecording = vi.fn().mockReturnValue(pending.promise);
    const dialog = await openEdit();
    save(dialog);
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled());
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog).toBeInTheDocument();
    pending.resolve({ data: {} });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('refuses a name that is too short, and says so', async () => {
    const dialog = await openEdit();
    fireEvent.change(within(dialog).getByLabelText(/Title/), { target: { value: 'x' } });
    save(dialog);
    expect(await within(dialog).findByText('Use 2 to 120 characters.')).toBeInTheDocument();
    expect(mutation('TechSimulatorUpdateRecording')).not.toHaveBeenCalled();
  });

  it('stays open when the server refused', async () => {
    ops.mut.TechSimulatorUpdateRecording = vi.fn().mockRejectedValue(refusal('That recording no longer exists.'));
    const dialog = await openEdit();
    save(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That recording no longer exists.'));
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});

describe('the privacy review', () => {
  it('approves with a note', async () => {
    await show();
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: ' Nothing private ' } });
    press('Approve');
    await waitFor(() =>
      expect(mutation('TechSimulatorReviewRecording')).toHaveBeenCalledWith({
        variables: { id: 'rec1', input: { status: 'APPROVED', note: 'Nothing private' } },
      }),
    );
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The recording was approved.'));
  });

  it('rejects', async () => {
    await show();
    press('Reject');
    await waitFor(() =>
      expect(mutation('TechSimulatorReviewRecording')).toHaveBeenCalledWith({ variables: { id: 'rec1', input: { status: 'REJECTED', note: '' } } }),
    );
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The recording was rejected.'));
  });

  it('refuses a note that is too long', async () => {
    await show();
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: 'x'.repeat(501) } });
    press('Approve');
    expect(await screen.findByText('Use at most 500 characters.')).toBeInTheDocument();
    expect(mutation('TechSimulatorReviewRecording')).not.toHaveBeenCalled();
  });

  it('does not read the list again when the server refused', async () => {
    ops.mut.TechSimulatorReviewRecording = vi.fn().mockRejectedValue(refusal('The recording is not ready.'));
    await show();
    const before = timesAsked(LIST);
    press('Approve');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The recording is not ready.'));
    expect(timesAsked(LIST)).toBe(before);
  });

  it('is decided only by a person who may publish; anybody else sees the verdict', async () => {
    allow(ALL.filter((permission) => permission !== 'simulator.video.publish'));
    await show({ privacy_status: 'APPROVED', privacy_reviewer_name: 'Ravi', privacy_reviewed_at: '2026-11-21T10:30:00.000Z' });
    expect(screen.getByText('Privacy review', { selector: 'h6, p' })).toBeInTheDocument();
    expect(screen.getByText(`Ravi, ${formatDateTime('2026-11-21T10:30:00.000Z')}`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('says who decided, when and why', async () => {
    await show({ privacy_status: 'REJECTED', privacy_note: 'A phone number shows', privacy_reviewer_name: 'Ravi', privacy_reviewed_at: '2026-11-21T10:30:00.000Z' });
    expect(screen.getByText(`Ravi, ${formatDateTime('2026-11-21T10:30:00.000Z')}`)).toBeInTheDocument();
    expect(screen.getByText('A phone number shows')).toBeInTheDocument();
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);
  });
});

describe('downloading and deleting', () => {
  it('saves the file from the link the server gives', async () => {
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(this: HTMLAnchorElement) {
      clicked.push(`${this.href} as ${this.download}`);
    });
    ops.mut.TechSimulatorDownloadRecording = vi
      .fn()
      .mockResolvedValue({ data: { downloadSimulatorRecording: { url: 'https://server.test/m?download=1', file_name: 'Booking flow.mp4' } } });
    await show();
    press('Download');
    await waitFor(() => expect(clicked).toEqual(['https://server.test/m?download=1 as Booking flow.mp4']));
  });

  it('opens nothing when the download was refused', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    ops.mut.TechSimulatorDownloadRecording = vi.fn().mockRejectedValue(refusal('You may not download recordings.', 'FORBIDDEN'));
    await show();
    press('Download');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('You may not download recordings.'));
    expect(click).not.toHaveBeenCalled();
  });

  it('deletes only after a yes, and closes', async () => {
    ops.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await show();
    press('Delete');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(ops.confirm.mock.calls[0][0]).toMatchObject({ destructive: true });
    expect(mutation('TechSimulatorDeleteRecording')).not.toHaveBeenCalled();
    press('Delete');
    await waitFor(() => expect(mutation('TechSimulatorDeleteRecording')).toHaveBeenCalledWith({ variables: { id: 'rec1' } }));
    await waitFor(() => expect(where()).not.toContain('recording='));
  });

  it('stays open when deleting was refused', async () => {
    ops.confirm.mockResolvedValue(true);
    ops.mut.TechSimulatorDeleteRecording = vi.fn().mockRejectedValue(refusal('Stop the recording first.'));
    await show();
    press('Delete');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Stop the recording first.'));
    expect(where()).toContain('recording=rec1');
  });
});

describe('making a video', () => {
  const openMake = async (title = 'Booking flow') => {
    await show({ title });
    press('Make a video');
    return screen.findByRole('dialog', { name: 'Make a video' });
  };
  const make = (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole('button', { name: 'Make a video' }));

  it('starts from the recording and opens the editor', async () => {
    ops.mut.TechSimulatorMakeVideo = vi.fn().mockResolvedValue({ data: { createSimulatorVideoProject: { id: 'vid1' } } });
    const dialog = await openMake();
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Booking flow');
    await choose(dialog, 'Shape', 'Square 1:1');
    await choose(dialog, 'Resolution', '720p');
    fireEvent.click(within(dialog).getByLabelText('Edit it automatically'));
    make(dialog);
    await waitFor(() =>
      expect(mutation('TechSimulatorMakeVideo')).toHaveBeenCalledWith({
        variables: { input: { name: 'Booking flow', preset: '720P', aspect: '1:1', auto_edit: false, recording_ids: ['rec1'] } },
      }),
    );
    await waitFor(() => expect(where()).toBe('/app-web-simulator/editor/vid1'));
  });

  it('asks for a name', async () => {
    const dialog = await openMake();
    fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: ' ' } });
    make(dialog);
    expect(await within(dialog).findByText('Use 2 to 120 characters.')).toBeInTheDocument();
  });

  it('stays when the server refused', async () => {
    ops.mut.TechSimulatorMakeVideo = vi.fn().mockRejectedValue(refusal('Every recording must be ready first.'));
    const dialog = await openMake();
    make(dialog);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Every recording must be ready first.'));
    expect(where()).toContain('/list');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });
});

describe('voice notes', () => {
  const track = { stop: vi.fn() };
  let recorder: FakeRecorder | null = null;
  let sound = 'sound';

  class FakeRecorder {
    static isTypeSupported = vi.fn();

    ondataavailable: (event: { data: Blob }) => void = () => undefined;

    onstop: () => void = () => undefined;

    constructor(
      public stream: { getTracks: () => (typeof track)[] },
      public options: { mimeType: string },
    ) {
      recorder = this;
    }

    start = vi.fn();

    stop = () => {
      this.ondataavailable({ data: new Blob([sound]) });
      this.onstop();
    };
  }

  const getUserMedia = vi.fn();

  beforeEach(() => {
    recorder = null;
    sound = 'sound';
    track.stop.mockReset();
    FakeRecorder.isTypeSupported.mockReset().mockImplementation((mime: string) => mime === 'audio/mp4');
    getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track] });
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:note');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    studio.answers.TechSimulatorVoiceNoteUploadLink = () => ({
      createUploadLink: { upload_id: 'u1', upload_url: 'https://server.test/upload?ticket=abc&fileName=voice-note.m4a' },
    });
    upload.mockResolvedValue({ id: 'media1' });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
  });

  const record = async () => {
    press('Record a voice note');
    await screen.findByText(/Recording a note for/);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Stop' })));
  };
  const keep = () => press('Keep the note');

  it('ask for the microphone only when pressed, play back, upload and are kept at that moment', async () => {
    await show();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.getByText('There are no voice notes yet.')).toBeInTheDocument();
    player().currentTime = 7.25;
    press('Record a voice note');
    expect(await screen.findByText('Recording a note for 0:07')).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(recorder?.options).toEqual({ mimeType: 'audio/mp4' });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Stop' })));
    expect(track.stop).toHaveBeenCalled();
    expect(await screen.findByLabelText('Your voice note')).toHaveAttribute('src', 'blob:note');
    fireEvent.change(screen.getByLabelText('What it is about (optional)'), { target: { value: ' The button ' } });
    keep();
    await waitFor(() =>
      expect(mutation('TechSimulatorAddVoiceNote')).toHaveBeenCalledWith({
        variables: { id: 'rec1', input: { media_id: 'media1', at_ms: 7250, note: 'The button' } },
      }),
    );
    const [file, pass] = upload.mock.calls[0];
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('voice-note.m4a');
    expect(file.type).toBe('audio/mp4');
    expect(pass).toEqual({ uploadUrl: 'https://server.test/upload', ticket: 'abc' });
    expect(studio.client.mutate.mock.calls[0][0].variables).toEqual({
      folder: '/simulator/voice-notes',
      file_name: 'voice-note.m4a',
      mime_type: 'audio/mp4',
      surface: 'PORTALS',
    });
    await waitFor(() => expect(screen.queryByLabelText('Your voice note')).not.toBeInTheDocument());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:note');
  });

  it('are listed, and move the player', async () => {
    await show({
      voice_notes: [
        { media_id: 'm1', at_ms: 5000, note: 'Look here', created_at: '2026-11-21T10:30:00.000Z' },
        { media_id: 'm2', at_ms: 9000, note: '', created_at: '2026-11-21T10:31:00.000Z' },
      ],
    });
    const list = screen.getByRole('list', { name: 'Voice notes' });
    expect(within(list).getByText('Voice note')).toBeInTheDocument();
    fireEvent.click(within(list).getByText('Look here'));
    expect(player().currentTime).toBe(5);
  });

  it('move nothing when there is no file to play, and start at the beginning', async () => {
    await show({ url: '', voice_notes: [{ media_id: 'm1', at_ms: 5000, note: 'Look here', created_at: '2026-11-21T10:30:00.000Z' }] });
    fireEvent.click(screen.getByText('Look here'));
    press('Record a voice note');
    expect(await screen.findByText('Recording a note for 0:00')).toBeInTheDocument();
  });

  it('can be thrown away', async () => {
    await show();
    await record();
    press('Discard');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Record a voice note' })).toBeInTheDocument());
    expect(upload).not.toHaveBeenCalled();
  });

  it('say when nothing was heard', async () => {
    sound = '';
    await show();
    await record();
    expect(await screen.findByText('Nothing was recorded. Try again.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your voice note')).not.toBeInTheDocument();
  });

  it('say when the microphone was refused', async () => {
    getUserMedia.mockRejectedValue(new Error('NotAllowedError'));
    await show();
    press('Record a voice note');
    expect(await screen.findByText(/The microphone could not be used/)).toBeInTheDocument();
    expect(logs.portal.tech.warn).toHaveBeenCalled();
  });

  it('fall back to Ogg, and say when no kept format can be recorded', async () => {
    FakeRecorder.isTypeSupported.mockImplementation((mime: string) => mime === 'audio/ogg');
    const view = await show();
    await record();
    keep();
    await waitFor(() => expect(upload.mock.calls[0][0].name).toBe('voice-note.ogg'));
    view.unmount();
    FakeRecorder.isTypeSupported.mockReturnValue(false);
    await show();
    press('Record a voice note');
    expect(await screen.findByText(/cannot record sound in a format Uploads keeps/)).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('are not offered by a browser without a recorder or a microphone', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    const view = await show();
    press('Record a voice note');
    expect(await screen.findByText(/cannot record sound/)).toBeInTheDocument();
    view.unmount();
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
    await show();
    press('Record a voice note');
    expect(await screen.findByText(/cannot record sound/)).toBeInTheDocument();
  });

  it('keep the clip when it could not be uploaded', async () => {
    upload.mockRejectedValue(new Error('That file is too large to upload'));
    await show();
    await record();
    keep();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('That file is too large to upload'));
    expect(screen.getByLabelText('Your voice note')).toBeInTheDocument();
    expect(mutation('TechSimulatorAddVoiceNote')).not.toHaveBeenCalled();
  });

  it('are refused when Uploads gives no place or no id', async () => {
    studio.client.mutate.mockResolvedValueOnce({ data: undefined });
    await show();
    await record();
    keep();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The voice note could not be uploaded. Try again.'));
    expect(upload).not.toHaveBeenCalled();
    ops.notifyError.mockClear();
    upload.mockResolvedValue({});
    studio.answers.TechSimulatorVoiceNoteUploadLink = () => ({ createUploadLink: { upload_id: 'u1', upload_url: 'https://server.test/upload' } });
    keep();
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The voice note could not be uploaded. Try again.'));
    expect(upload.mock.calls[0][1]).toEqual({ uploadUrl: 'https://server.test/upload', ticket: '' });
    expect(mutation('TechSimulatorAddVoiceNote')).not.toHaveBeenCalled();
  });

  it('refuse a note that is too long', async () => {
    await show();
    await record();
    fireEvent.change(screen.getByLabelText('What it is about (optional)'), { target: { value: 'x'.repeat(201) } });
    keep();
    expect(await screen.findByText('Use at most 200 characters.')).toBeInTheDocument();
  });

  it('let go of the microphone when the page is left', async () => {
    const view = await show();
    press('Record a voice note');
    await screen.findByText(/Recording a note for/);
    expect(track.stop).not.toHaveBeenCalled();
    view.unmount();
    expect(track.stop).toHaveBeenCalled();
  });
});
