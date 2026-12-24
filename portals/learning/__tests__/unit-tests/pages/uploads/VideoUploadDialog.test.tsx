import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { VideoUploadDialog as PublicDialog } from '../../../../src/pages/uploads';
import VideoUploadDialog from '../../../../src/pages/uploads/upload-dialog';
import { codedError, renderScreen, sentNamed, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../helpers/render';
import { videoRow, videosPage } from '../../helpers/uploadsKit';

const MB = 1024 * 1024;
const h = vi.hoisted(() => ({
  caps: { maxVideoBytes: 100 * 1024 * 1024, maxImageBytes: 5 * 1024 * 1024, allowedVideoFormats: ['mp4'] },
  direct: vi.fn(),
  readDuration: vi.fn(),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

vi.mock('@duncit/media-picker', () => ({ useUploadCaps: () => h.caps, directUploadToImagekit: h.direct, uploadImageToImagekit: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: h.notifySuccess, notifyError: h.notifyError }));
vi.mock('../../../../src/pages/uploads/mediaProbe', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../../src/pages/uploads/mediaProbe')>()), readVideoDuration: h.readDuration }));

const VIDEO = Object.defineProperty(new File(['x'], 'lesson.mp4', { type: 'video/mp4' }), 'size', { value: 4 * MB });
const onClose = vi.fn();
const onSaved = vi.fn();

function mount(props: Partial<Parameters<typeof VideoUploadDialog>[0]> = {}, answers: Record<string, ScriptedAnswer> = {}) {
  const sent: SentOperation[] = [];
  renderScreen(
    <VideoUploadDialog open onClose={onClose} onSaved={onSaved} {...props} />,
    { LearningPortalVideos: videosPage([]), LearningVideoCreate: { createTutorial: { __typename: 'Tutorial', id: 'new-1' } }, LearningVideoUpdate: { updateTutorial: { __typename: 'Tutorial', id: 'v1' } }, ...answers },
    '/',
    sent,
  );
  return sent;
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save video' }));
const fillNewVideo = async () => {
  fireEvent.change(screen.getByRole('textbox', { name: /^Title/ }), { target: { value: 'CRM basics' } });
  fireEvent.change(screen.getByTestId('upload-video-input'), { target: { files: [VIDEO] } });
  await screen.findByText('Uploaded, length 2:05, 4 MB');
};

beforeEach(() => {
  vi.clearAllMocks();
  h.readDuration.mockResolvedValue(125);
  h.direct.mockResolvedValue('https://cdn.test/lesson.mp4');
});

describe('the public export', () => {
  it('is the dialog every page opens from its Add upload button', () => {
    expect(PublicDialog).toBe(VideoUploadDialog);
  });
});

describe('adding a video', () => {
  it('shows the add dialog with the console and playlist of the page that opened it', () => {
    mount({ defaults: { portal: 'finance', playlist: 'Close' } });
    expect(screen.getByRole('dialog', { name: 'Add a training video' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Console/ })).toHaveTextContent('Finance');
    expect(screen.getByRole('combobox', { name: 'Playlist' })).toHaveValue('Close');
  });

  it('saves the new video, says so, and closes', async () => {
    const sent = mount({ defaults: { portal: 'crm' } });
    await fillNewVideo();
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(sentNamed(sent, 'LearningVideoCreate')[0].variables).toMatchObject({
      input: { title: 'CRM basics', portal: 'crm', topic: 'staff-training', audience: 'STAFF', status: 'DRAFT', language: 'en', video_url: 'https://cdn.test/lesson.mp4', duration_sec: 125, size_bytes: 4 * MB },
    });
    expect(h.notifySuccess).toHaveBeenCalledWith('Video added');
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('stays open with the reason when the server refuses', async () => {
    mount({ defaults: { portal: 'crm' } }, { LearningVideoCreate: codedError('INTERNAL_SERVER_ERROR') });
    await fillNewVideo();
    save();
    expect(await screen.findByText("We couldn't save the video.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('does not send a form that is not valid', async () => {
    const sent = mount();
    save();
    expect(await screen.findByText('Give the video a title.')).toBeInTheDocument();
    expect(sentNamed(sent, 'LearningVideoCreate')).toEqual([]);
  });

  it('does not close while the video is being saved, and shows it is saving', async () => {
    mount({ defaults: { portal: 'crm' } }, { LearningVideoCreate: STAY_PENDING });
    await fillNewVideo();
    save();
    expect(await screen.findByRole('button', { name: 'Saving' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('editing a video', () => {
  it('starts from the video and updates that same video', async () => {
    const sent = mount({ video: videoRow('v1', { title: 'Old title' }) });
    expect(screen.getByRole('dialog', { name: 'Edit video' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Title/ })).toHaveValue('Old title');
    fireEvent.change(screen.getByRole('textbox', { name: /^Title/ }), { target: { value: 'New title' } });
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(sentNamed(sent, 'LearningVideoUpdate')[0].variables).toMatchObject({ tutorial_id: 'v1', input: { title: 'New title', portal: 'crm' } });
    expect(sentNamed(sent, 'LearningVideoCreate')).toEqual([]);
    expect(h.notifySuccess).toHaveBeenCalledWith('Video updated');
  });
});

describe('leaving the dialog', () => {
  it('closes from Cancel without saving, and forgets an earlier refusal', async () => {
    const sent = mount({ defaults: { portal: 'crm' } }, { LearningVideoCreate: codedError('INTERNAL_SERVER_ERROR') });
    await fillNewVideo();
    save();
    await screen.findByText("We couldn't save the video.");
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sentNamed(sent, 'LearningVideoCreate')).toHaveLength(1);
  });

  it('shows nothing when it is not open', () => {
    mount({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
