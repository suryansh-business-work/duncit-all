import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import EditVideoButton from '../../../src/components/EditVideoButton';
import CurrentVideoFile from '../../../src/pages/uploads/upload-dialog/CurrentVideoFile';
import { codedError, renderScreen, sentNamed, type ScriptedAnswer, type SentOperation } from '../helpers/render';
import { videoRow } from '../helpers/uploadsKit';

const spies = vi.hoisted(() => ({ saveLink: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/shell', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/shell')>()), saveLink: spies.saveLink }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifyError: spies.notifyError }));
vi.mock('../../../src/pages/uploads', () => ({
  VideoUploadDialog: ({ open, video, onClose, onSaved }: { open: boolean; video: { title: string }; onClose: () => void; onSaved: () => void }) =>
    open ? (
      <section aria-label={`Editing ${video.title}`}>
        <button type="button" onClick={onSaved}>saved</button>
        <button type="button" onClick={onClose}>close</button>
      </section>
    ) : null,
}));

const record = (over: Record<string, unknown> = {}) => ({ learningVideo: { __typename: 'Tutorial', ...videoRow('v1'), ...over } });

beforeEach(() => {
  spies.saveLink.mockReset();
  spies.notifyError.mockReset();
});

describe('EditVideoButton', () => {
  const mount = (answer: ScriptedAnswer, sent: SentOperation[] = []) => renderScreen(<EditVideoButton tutorialId="v1" title="Video v1" />, { LearningVideo: answer }, '/', sent);

  it("reads the video's record on press, opens the dialog on it and closes it again", async () => {
    const sent: SentOperation[] = [];
    mount(record(), sent);
    expect(sent).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Video v1' }));

    expect(await screen.findByRole('region', { name: 'Editing Video v1' })).toBeTruthy();
    expect(sentNamed(sent, 'LearningVideo')[0]?.variables).toEqual({ tutorial_id: 'v1' });
    fireEvent.click(screen.getByRole('button', { name: 'saved' }));
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.queryByRole('region', { name: 'Editing Video v1' })).toBeNull();
    expect(spies.notifyError).not.toHaveBeenCalled();
  });

  it.each([
    ['the server refuses', codedError('FORBIDDEN')],
    ['the video is gone', { learningVideo: null }],
  ])('says it could not open the video when %s', async (_why, answer) => {
    mount(answer);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Video v1' }));

    await waitFor(() => expect(spies.notifyError).toHaveBeenCalledWith("We couldn't open this video for editing."));
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Video v1' }).hasAttribute('disabled')).toBe(false);
  });
});

describe('CurrentVideoFile', () => {
  const file = { downloadTutorial: { __typename: 'TutorialDownload', url: 'https://cdn.test/signed/v1.mp4', file_name: 'Video v1.mp4' } };
  const mount = (answer: ScriptedAnswer, over: Parameters<typeof videoRow>[1] = {}, sent: SentOperation[] = []) =>
    renderScreen(<CurrentVideoFile video={videoRow('v1', over)} />, { DownloadLearning: answer }, '/', sent);

  it('names the stored file with its length and size, and plays it in a new tab', () => {
    mount(file, { video_url: 'https://cdn.test/videos/intro.mp4?token=abc' });

    expect(screen.getByText('Current file: intro.mp4')).toBeTruthy();
    expect(screen.getByText('2:05 · 5 MB')).toBeTruthy();
    const play = screen.getByRole('link', { name: 'Play current video' });
    expect(play.getAttribute('href')).toBe('https://cdn.test/videos/intro.mp4?token=abc');
    expect(play.getAttribute('target')).toBe('_blank');
  });

  it('says the size is unknown rather than zero, and keeps an address with no file name whole', () => {
    mount(file, { size_bytes: 0, video_url: '/' });

    expect(screen.getByText('Current file: /')).toBeTruthy();
    expect(screen.getByText(/Size not known/)).toBeTruthy();
    expect(screen.queryByText(/0 GB/)).toBeNull();
  });

  it('asks the server for the file, then saves it under the name it answers', async () => {
    const sent: SentOperation[] = [];
    mount(file, {}, sent);

    fireEvent.click(screen.getByRole('button', { name: 'Download Video v1' }));

    await waitFor(() => expect(spies.saveLink).toHaveBeenCalledWith('https://cdn.test/signed/v1.mp4', 'Video v1.mp4'));
    expect(sentNamed(sent, 'DownloadLearning')[0]?.variables).toEqual({ tutorial_id: 'v1' });
  });

  it('says why even when the browser throws a plain message while saving', async () => {
    spies.saveLink.mockImplementation(() => {
      throw 'blocked by the browser';
    });
    mount(file);

    fireEvent.click(screen.getByRole('button', { name: 'Download Video v1' }));

    await waitFor(() => expect(spies.notifyError).toHaveBeenCalledWith(expect.stringContaining('blocked by the browser')));
  });

  it.each([
    ['the server refuses', new Error('Downloads are switched off'), 'Downloads are switched off'],
    ['there is no file', { downloadTutorial: null }, 'learning-no-file'],
  ])('saves nothing and says why when %s', async (_why, answer, reason) => {
    mount(answer);

    fireEvent.click(screen.getByRole('button', { name: 'Download Video v1' }));

    await waitFor(() => expect(spies.notifyError).toHaveBeenCalledWith(expect.stringContaining(reason)));
    expect(spies.saveLink).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Download Video v1' }).hasAttribute('disabled')).toBe(false);
  });
});
