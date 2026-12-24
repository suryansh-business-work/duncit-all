/**
 * LearningEngagementBar: the counts under a video, like and save shown at once
 * and put back on refusal, share and download, and the live comment count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { setupUser } from './helpers/clipboard';
import LearningEngagementBar from '../src/learning-comments/LearningEngagementBar';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import { commentsClient } from './helpers/commentsTestkit';
import { STAY_PENDING, type SentOperation } from './helpers/learningApollo';

const h = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (orig) => ({ ...(await orig<typeof import('@duncit/dialogs')>()), notifyError: h.notifyError, notifySuccess: h.notifySuccess }));

const VIDEO = { id: 'vid1', like_count: 3, liked_by_me: false, save_count: 1, saved_by_me: false, share_count: 2, download_count: 4, comment_count: 5 };
const writeText = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(LEARNING_LOGGER, 'warn').mockImplementation(() => undefined);
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

function setup(answers: Parameters<typeof commentsClient>[0] = {}, props: Partial<Parameters<typeof LearningEngagementBar>[0]> = {}) {
  const sent: SentOperation[] = [];
  const { client, wrapper } = commentsClient(answers, sent);
  const view = render(<LearningEngagementBar video={VIDEO} {...props} />, { wrapper });
  return { ...view, client, sent, user: setupUser() };
}

afterEach(() => vi.restoreAllMocks());

describe('the counts', () => {
  it('shows every count beside its action, and the comments as an icon with a spoken count', () => {
    setup();
    for (const name of ['Like 3', 'Save 1', 'Share 2', 'Download 4']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '5 comments' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Video actions' })).toBeInTheDocument();
  });

  it('words a single comment in the singular', () => {
    setup({}, { video: { ...VIDEO, comment_count: 1 } });
    expect(screen.getByRole('img', { name: '1 comment' })).toBeInTheDocument();
  });

  it('turns the comment count into a button to the comments when the page has them', async () => {
    const onOpenComments = vi.fn();
    const { user } = setup({}, { onOpenComments });
    await user.click(screen.getByRole('button', { name: '5 comments' }));
    expect(onOpenComments).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('img', { name: '5 comments' })).not.toBeInTheDocument();
  });

  it('follows the video when its numbers change', () => {
    const { rerender } = setup();
    rerender(<LearningEngagementBar video={{ ...VIDEO, like_count: 10, liked_by_me: true, comment_count: 6 }} />);
    expect(screen.getByRole('button', { name: 'Liked 10' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('img', { name: '6 comments' })).toBeInTheDocument();
  });
});

describe('like and save', () => {
  it('shows a like at once and then the count the server settled on', async () => {
    const answers = { LearningEngagementLike: { toggleTutorialLike: { __typename: 'TutorialLikeResult', tutorial_id: 'vid1', liked: true, like_count: 8 } } };
    const { user, sent } = setup(answers);
    await user.click(screen.getByRole('button', { name: 'Like 3' }));
    expect(await screen.findByRole('button', { name: 'Liked 8' })).toHaveAttribute('aria-pressed', 'true');
    expect(sent[0]).toEqual({ name: 'LearningEngagementLike', variables: { tutorial_id: 'vid1' } });
  });

  it('shows the like before the server answers, and takes it back when it refuses', async () => {
    const pending = setup({ LearningEngagementLike: STAY_PENDING });
    await pending.user.click(screen.getByRole('button', { name: 'Like 3' }));
    expect(await screen.findByRole('button', { name: 'Liked 4' })).toBeInTheDocument();
    pending.unmount();
    const { user } = setup({ LearningEngagementLike: new Error('offline') });
    await user.click(screen.getByRole('button', { name: 'Like 3' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save your like."));
    expect(screen.getByRole('button', { name: 'Like 3' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('saves and un-saves with the server\'s count, and puts the save back on refusal', async () => {
    const saved = { LearningEngagementSave: { toggleTutorialSave: { __typename: 'TutorialSaveResult', tutorial_id: 'vid1', saved: true, save_count: 2 } } };
    const first = setup(saved);
    await first.user.click(screen.getByRole('button', { name: 'Save 1' }));
    expect(await screen.findByRole('button', { name: 'Saved 2' })).toHaveAttribute('aria-pressed', 'true');
    first.unmount();
    const { user } = setup({ LearningEngagementSave: new Error('offline') });
    await user.click(screen.getByRole('button', { name: 'Save 1' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save this video."));
    expect(screen.getByRole('button', { name: 'Save 1' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('takes a like back and shows the server\'s count, and never counts below zero', async () => {
    const unliked = { LearningEngagementLike: { toggleTutorialLike: { __typename: 'TutorialLikeResult', tutorial_id: 'vid1', liked: false, like_count: 1 } } };
    const first = setup(unliked, { video: { ...VIDEO, liked_by_me: true } });
    await first.user.click(screen.getByRole('button', { name: 'Liked 3' }));
    expect(await screen.findByRole('button', { name: 'Like 1' })).toHaveAttribute('aria-pressed', 'false');
    first.unmount();

    const { user } = setup({ LearningEngagementLike: STAY_PENDING }, { video: { ...VIDEO, liked_by_me: true, like_count: 0 } });
    await user.click(screen.getByRole('button', { name: 'Liked 0' }));
    expect(await screen.findByRole('button', { name: 'Like 0' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('takes a save back at once, and puts it back when the server refuses', async () => {
    const pending = setup({ LearningEngagementSave: STAY_PENDING }, { video: { ...VIDEO, saved_by_me: true } });
    await pending.user.click(screen.getByRole('button', { name: 'Saved 1' }));
    expect(await screen.findByRole('button', { name: 'Save 0' })).toHaveAttribute('aria-pressed', 'false');
    pending.unmount();

    const { user } = setup({ LearningEngagementSave: new Error('offline') }, { video: { ...VIDEO, saved_by_me: true } });
    await user.click(screen.getByRole('button', { name: 'Saved 1' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save this video."));
    expect(screen.getByRole('button', { name: 'Saved 1' })).toHaveAttribute('aria-pressed', 'true');
  });


  it('treats an answer with no data as a refusal', async () => {
    const { user, client } = setup();
    vi.spyOn(client, 'mutate').mockResolvedValueOnce({ data: undefined });
    await user.click(screen.getByRole('button', { name: 'Like 3' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't save your like."));
    expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'engagementLike', { message: 'learning-no-answer' });
  });
});

describe('share', () => {
  const recorded = { LearningEngagementShare: { recordTutorialShare: { __typename: 'TutorialActivityResult', tutorial_id: 'vid1', count: 3 } } };

  it('copies the watch link, tells the person and shows the new count', async () => {
    const { user } = setup(recorded);
    await user.click(screen.getByRole('button', { name: 'Share 2' }));
    expect(await screen.findByRole('button', { name: 'Share 3' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/watch/vid1`);
    expect(h.notifySuccess).toHaveBeenCalledWith('Link copied');
  });

  it('copies the link the page gave instead', async () => {
    const { user } = setup(recorded, { shareUrl: 'https://learning.test/watch/vid1?t=30' });
    await user.click(screen.getByRole('button', { name: 'Share 2' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://learning.test/watch/vid1?t=30'));
  });

  it('records nothing when the link cannot be copied', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const { user, sent } = setup(recorded);
    await user.click(screen.getByRole('button', { name: 'Share 2' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't copy the link."));
    expect(sent).toEqual([]);
  });

  it('keeps the link as copied when only the count is missed', async () => {
    const { user } = setup({ LearningEngagementShare: new Error('offline') });
    await user.click(screen.getByRole('button', { name: 'Share 2' }));
    await waitFor(() => expect(LEARNING_LOGGER.warn).toHaveBeenCalledWith('LearningPage', 'engagementShare', { message: expect.stringContaining('offline') }));
    expect(h.notifySuccess).toHaveBeenCalledWith('Link copied');
    expect(screen.getByRole('button', { name: 'Share 2' })).toBeInTheDocument();
  });
});

describe('download', () => {
  it('opens the file the server prepared', async () => {
    const link: { href?: string; download?: string }[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      link.push({ href: this.href, download: this.download });
    });
    const answers = { LearningEngagementDownload: { downloadTutorial: { __typename: 'TutorialDownload', tutorial_id: 'vid1', url: 'https://cdn.test/vid1.mp4', file_name: 'vid1.mp4' } } };
    const { user } = setup(answers);
    await user.click(screen.getByRole('button', { name: 'Download 4' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(link).toEqual([{ href: 'https://cdn.test/vid1.mp4', download: 'vid1.mp4' }]);
  });

  it('says so when the file cannot be prepared', async () => {
    const { user } = setup({ LearningEngagementDownload: new Error('forbidden') });
    await user.click(screen.getByRole('button', { name: 'Download 4' }));
    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith("We couldn't prepare the download."));
  });
});
