/**
 * The Download menu: the video at the quality picked (the original through the
 * server, which checks and counts it), and each subtitle track as SRT, VTT or a
 * transcript.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningDownloadMenu, { type LearningDownloadMenuProps } from '../src/learning-player/LearningDownloadMenu';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import { ORIGINAL_SOURCE, P360_SOURCE, P720_SOURCE } from './helpers/learningModel';
import { renderWithLearningApollo, type ScriptedAnswer, type SentOperation } from './helpers/learningApollo';

const files = vi.hoisted(() => ({ saveLink: vi.fn(), saveText: vi.fn() }));
vi.mock('../src/learning-player/learningFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/learning-player/learningFiles')>()),
  saveLink: files.saveLink,
  saveText: files.saveText,
}));

const STORED: Record<string, ScriptedAnswer> = {
  DownloadLearning: {
    downloadTutorial: { __typename: 'TutorialDownload', tutorial_id: 't1', url: 'https://files.test/stored.mp4?sig=1', file_name: 'Set timings.mp4' },
  },
};

const EN_CUES = [
  { start_ms: 1000, end_ms: 3500, text: 'Open the studio' },
  { start_ms: 4000, end_ms: 6000, text: 'Set hours\nnow' },
];
const TRACKS = [
  { language: 'en', cues: EN_CUES },
  { language: 'hi-IN', cues: [{ start_ms: 0, end_ms: 1000, text: 'स्टूडियो खोलें' }] },
  { language: 'fr', cues: [{ start_ms: 0, end_ms: 1000, text: 'Ouvrez le studio' }] },
];

beforeEach(() => {
  files.saveLink.mockReset();
  files.saveText.mockReset();
  vi.spyOn(LEARNING_LOGGER, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

function mount(props: Partial<LearningDownloadMenuProps> = {}, answers: Record<string, ScriptedAnswer> = STORED) {
  const sent: SentOperation[] = [];
  renderWithLearningApollo(<LearningDownloadMenu tutorialId="t1" title="Set timings" options={[ORIGINAL_SOURCE, P720_SOURCE, P360_SOURCE]} tracks={TRACKS} {...props} />, answers, sent);
  return { sent, user: userEvent.setup() };
}

const open = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Download' }));
const item = (name: string | RegExp) => screen.getByRole('menuitem', { name });
const requested = (sent: readonly SentOperation[]) => sent.filter((operation) => operation.name === 'DownloadLearning');

describe('LearningDownloadMenu - the menu', () => {
  it('opens a menu from its button, with each file the video can be saved as and its size', async () => {
    const { user } = mount({ tracks: [] });
    const button = screen.getByRole('button', { name: 'Download' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await open(user);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Video')).toBeInTheDocument();
    expect(item(/^Original/)).toHaveTextContent('50.0 MB');
    expect(item(/^720p/)).toHaveTextContent('10.0 MB');
    expect(item(/^360p/)).toHaveTextContent(/^360p$/);
    expect(screen.queryByRole('separator')).not.toBeInTheDocument();
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
  });

  it('adds SRT, VTT and transcript for each ready subtitle track, in the language\'s name', async () => {
    const { user } = mount();
    await open(user);
    expect(screen.getByRole('separator')).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem')).toHaveLength(3 + TRACKS.length * 3);

    for (const language of ['English', 'Hindi', 'fr']) {
      expect(item(`Subtitles, ${language} (SRT)`)).toBeInTheDocument();
      expect(item(`Subtitles, ${language} (VTT)`)).toBeInTheDocument();
      expect(item(`Transcript, ${language} (text)`)).toBeInTheDocument();
    }
  });

  it('closes on Escape', async () => {
    const { user } = mount();
    await open(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });
});

describe('LearningDownloadMenu - the video', () => {
  it('saves the original from the link the server gives, with the file name it gives', async () => {
    const { user, sent } = mount();
    await open(user);
    await user.click(item(/^Original/));

    await waitFor(() => expect(files.saveLink).toHaveBeenCalledTimes(1));
    expect(files.saveLink).toHaveBeenCalledWith('https://files.test/stored.mp4?sig=1', 'Set timings.mp4');
    expect(requested(sent)).toHaveLength(1);
    expect(requested(sent)[0]?.variables).toEqual({ tutorial_id: 't1' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('asks the server first for a smaller copy too, then saves it from its own address', async () => {
    const { user, sent } = mount();
    await open(user);
    await user.click(item(/^720p/));

    await waitFor(() => expect(files.saveLink).toHaveBeenCalledTimes(1));
    expect(files.saveLink).toHaveBeenCalledWith(P720_SOURCE.url, 'Set timings 720p.mp4');
    expect(requested(sent)).toHaveLength(1);
  });

  it('says it could not prepare the download, and saves nothing, when the server refuses', async () => {
    const { user } = mount({}, { DownloadLearning: new Error('server said no') });
    await open(user);
    await user.click(item(/^Original/));

    expect(await screen.findByText("We couldn't prepare the download.")).toBeInTheDocument();
    expect(files.saveLink).not.toHaveBeenCalled();
    expect(LEARNING_LOGGER.error).toHaveBeenCalledWith('LearningPage', 'download', { message: expect.stringContaining('server said no') });
  });

  it('says the same when the server answers with no file at all', async () => {
    const { user } = mount({}, { DownloadLearning: { downloadTutorial: null } });
    await open(user);
    await user.click(item(/^720p/));

    expect(await screen.findByText("We couldn't prepare the download.")).toBeInTheDocument();
    expect(files.saveLink).not.toHaveBeenCalled();
    expect(LEARNING_LOGGER.error).toHaveBeenCalledWith('LearningPage', 'download', { message: 'downloadTutorial answered nothing' });
  });

  it('takes the note away when the viewer clicks elsewhere', async () => {
    const { user } = mount({}, { DownloadLearning: new Error('server said no') });
    await open(user);
    await user.click(item(/^Original/));
    await screen.findByText("We couldn't prepare the download.");

    await user.click(document.body);
    await waitFor(() => expect(screen.queryByText("We couldn't prepare the download.")).not.toBeInTheDocument());
  });
});

describe('LearningDownloadMenu - the subtitles and the transcript', () => {
  const SRT = '1\n00:00:01,000 --> 00:00:03,500\nOpen the studio\n\n2\n00:00:04,000 --> 00:00:06,000\nSet hours\nnow\n';
  const VTT = 'WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.500\nOpen the studio\n\n2\n00:00:04.000 --> 00:00:06.000\nSet hours\nnow\n';
  const TRANSCRIPT = 'Set timings\n\n[0:01] Open the studio\n[0:04] Set hours now\n';

  it.each([
    ['Subtitles, English (SRT)', SRT, 'Set timings en.srt', 'text/plain'],
    ['Subtitles, English (VTT)', VTT, 'Set timings en.vtt', 'text/vtt'],
    ['Transcript, English (text)', TRANSCRIPT, 'Set timings en.txt', 'text/plain'],
  ])('saves "%s" as a file of its own kind', async (name, content, fileName, type) => {
    const { user, sent } = mount();
    await open(user);
    await user.click(item(name));

    expect(files.saveText).toHaveBeenCalledTimes(1);
    expect(files.saveText).toHaveBeenCalledWith(content, fileName, type);
    // These are made in the browser: no server round trip, no video saved.
    expect(requested(sent)).toHaveLength(0);
    expect(files.saveLink).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('names the file after the track\'s own language code', async () => {
    const { user } = mount();
    await open(user);
    await user.click(item('Subtitles, Hindi (SRT)'));
    expect(files.saveText).toHaveBeenCalledWith(expect.stringContaining('स्टूडियो खोलें'), 'Set timings hi-IN.srt', 'text/plain');
  });
});
