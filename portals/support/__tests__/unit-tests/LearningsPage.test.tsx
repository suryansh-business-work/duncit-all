import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import TutorialsPage from '../../src/pages/tutorials/TutorialsPage';
import { tutorialSchema, blankTutorialValues } from '../../src/pages/tutorials/tutorial-form';
import { saveErrorMessage } from '../../src/pages/tutorials/errors';
import { ConfirmProvider } from '@duncit/dialogs';
import { renderWithProviders } from '../testkit';
import {
  makeLearning,
  makeSettings,
  setStatusErrorMock,
  setStatusMock,
  settingsMock,
  shareLinkMock,
  statsMock,
  studioAppsMock,
  tableMock,
  topicsMock,
} from '../mocks/learnings.mock';

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/dialogs', async (original) => ({
  ...(await original<object>()),
  notifySuccess: notify.success,
  notifyError: notify.error,
}));

const base = () => [settingsMock(), statsMock(), topicsMock(), studioAppsMock()];
const renderPage = (mocks: ReturnType<typeof base>) =>
  renderWithProviders(<TutorialsPage />, {
    mocks,
    initialEntries: ['/learnings'],
    routes: (
      <>
        <Route path="/learnings" element={<ConfirmProvider><TutorialsPage /></ConfirmProvider>} />
        <Route path="/learnings/insights" element={<p>insights page</p>} />
      </>
    ),
  });

const openMenu = async (title = 'Join a pod') => {
  fireEvent.click(await screen.findByRole('button', { name: `Actions: ${title}` }));
  return screen.findByRole('menu');
};
const pick = async (name: string) => fireEvent.click(within(await openMenu()).getByRole('menuitem', { name }));

const writeText = vi.fn();
beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText }, configurable: true });
});

describe('the Learnings table', () => {
  it('links to the settings and the insights', async () => {
    renderPage([...base(), tableMock([makeLearning()])]);
    expect(await screen.findByTestId('tutorial-open-settings')).toHaveAttribute('href', '/learnings/settings');
    expect(screen.getByTestId('tutorial-open-insights')).toHaveAttribute('href', '/learnings/insights');
  });

  it('plays the whole video without leaving the table', async () => {
    renderPage([...base(), tableMock([makeLearning()])]);
    await pick('Watch');
    const video = await screen.findByTestId('tutorial-preview-video');
    // The stored file, not ImageKit's metered re-encode.
    expect(video).toHaveAttribute('src', expect.stringContaining('tr=orig-true'));
    fireEvent.click(screen.getByTestId('tutorial-preview-close'));
    await waitFor(() => expect(screen.queryByTestId('tutorial-preview-video')).toBeNull());
  });

  it('unpublishes from the row', async () => {
    renderPage([...base(), tableMock([makeLearning()]), setStatusMock('DRAFT')]);
    await pick('Unpublish');
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Back to draft. Members no longer see it.'));
  });

  it('publishes a draft, and says so when that fails', async () => {
    renderPage([...base(), tableMock([makeLearning({ status: 'DRAFT' })]), setStatusErrorMock()]);
    await pick('Publish');
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("Couldn't change the status."));
  });

  it('copies the tracked link of a published learning', async () => {
    renderPage([...base(), tableMock([makeLearning()]), shareLinkMock('https://duncit.com/Ab12')]);
    await pick('Copy share link');
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://duncit.com/Ab12'));
    expect(notify.success).toHaveBeenCalledWith('Share link copied');
  });

  it('never mints a link for a draft', async () => {
    renderPage([...base(), tableMock([makeLearning({ status: 'DRAFT' })])]);
    await pick('Copy share link');
    expect(notify.error).toHaveBeenCalledWith('Publish it first. A draft has no share link.');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('says so when the link cannot be had', async () => {
    renderPage([...base(), tableMock([makeLearning()])]);
    await pick('Copy share link');
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("Couldn't get the share link."));
  });

  it('copies nothing when the server answers without a link', async () => {
    const noLink = { ...shareLinkMock('unused'), result: { data: null } };
    renderPage([...base(), tableMock([makeLearning()]), noLink]);
    await pick('Copy share link');
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("Couldn't get the share link."));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('opens the insights of that one learning', async () => {
    renderPage([...base(), tableMock([makeLearning()])]);
    await pick('Insights');
    expect(await screen.findByText('insights page')).toBeInTheDocument();
  });
});

describe('the editor', () => {
  it('states the limits a video has to meet, and where to change them', async () => {
    renderPage([...base(), tableMock([])]);
    fireEvent.click(await screen.findByTestId('tutorial-new'));
    const rules = await screen.findByTestId('tutorial-video-rules');
    expect(rules).toHaveTextContent('Up to 100 MB');
    expect(rules).toHaveTextContent('MP4, WEBM');
    expect(rules).toHaveTextContent('0:10 to 3:00');
    expect(rules).toHaveTextContent('ImageKit, or the VPS for large files');
    expect(within(rules).getByRole('link')).toHaveAttribute('href', '/learnings/settings');
  });

  it.each([
    ['VPS', 'Kept on the VPS'],
    ['IMAGEKIT', 'Kept on ImageKit'],
  ] as const)('names the store when it is %s', async (video_storage, label) => {
    renderPage([settingsMock(makeSettings({ video_storage, require_vertical: true })), statsMock(), topicsMock(), tableMock([])]);
    fireEvent.click(await screen.findByTestId('tutorial-new'));
    const rules = await screen.findByTestId('tutorial-video-rules');
    expect(rules).toHaveTextContent(label);
    expect(rules).toHaveTextContent('Vertical only');
  });

  it('sends Support to the topics when there is none yet', async () => {
    renderPage([settingsMock(), statsMock(), topicsMock([]), tableMock([])]);
    fireEvent.click(await screen.findByTestId('tutorial-new'));
    expect(await screen.findByRole('link', { name: 'Add a topic' })).toHaveAttribute('href', '/learnings/topics');
  });

  it('asks for a thumbnail and a description only when the settings do', async () => {
    renderPage([
      settingsMock(makeSettings({ require_thumbnail: true, require_description: true })),
      statsMock(),
      topicsMock(),
      tableMock([]),
    ]);
    fireEvent.click(await screen.findByTestId('tutorial-new'));
    await screen.findByTestId('tutorial-video-rules');
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Join a pod' } });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText('Add a thumbnail.')).toBeInTheDocument();
    expect(screen.getByText('Add a description.')).toBeInTheDocument();
  });
});

describe('tutorialSchema', () => {
  const t = (key: string) => key;
  const values = { ...blankTutorialValues('joining'), title: 'Join', video_url: 'https://x.test/a.mp4' };
  const fields = (result: ReturnType<ReturnType<typeof tutorialSchema>['safeParse']>) =>
    result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));

  it('holds a new video to the length limits, and lets an unread length through', () => {
    const schema = tutorialSchema(t, makeSettings());
    expect(fields(schema.safeParse({ ...values, duration_sec: 5 }))).toEqual(['video_url']);
    expect(fields(schema.safeParse({ ...values, duration_sec: 181 }))).toEqual(['video_url']);
    expect(fields(schema.safeParse({ ...values, duration_sec: 180 }))).toEqual([]);
    expect(fields(schema.safeParse({ ...values, duration_sec: 0 }))).toEqual([]);
  });

  it('never re-judges the video already saved, and applies nothing before the settings load', () => {
    const saved = tutorialSchema(t, makeSettings(), values.video_url);
    expect(fields(saved.safeParse({ ...values, duration_sec: 500 }))).toEqual([]);
    expect(fields(tutorialSchema(t).safeParse({ ...values, duration_sec: 500 }))).toEqual([]);
  });
});

describe('saveErrorMessage', () => {
  it('keeps the server\'s words for a refusal and the console\'s for anything else', () => {
    expect(saveErrorMessage(new Error('socket hang up'), 'Could not save.')).toBe('Could not save.');
  });
});
