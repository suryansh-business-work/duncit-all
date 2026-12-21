import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOWNLOAD_LEARNING,
  MARK_LEARNING_WATCHED,
  RATE_LEARNING,
  RECORD_LEARNING_SHARE,
  TOGGLE_LEARNING_LIKE,
  TOGGLE_LEARNING_SAVE,
} from '../queries';
import { card, page, renderLearnings } from './testkit';

const h = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), shareUrl: vi.fn() }));
vi.mock('../../../components/notify', () => ({ notifySuccess: h.success, notifyError: h.error, notify: vi.fn() }));
vi.mock('../../../lib/share-link', () => ({ shareUrl: h.shareUrl }));

const LINK = 'https://duncit.com/Ab12';
const answer = (query: unknown, variables: Record<string, unknown>, data: Record<string, unknown>) =>
  ({ request: { query, variables }, result: vi.fn(() => ({ data })) }) as never;
const failure = (query: unknown) => ({ request: { query, variables: () => true }, error: new Error('down') }) as never;

const saveMock = (saved: boolean, save_count: number) =>
  answer(TOGGLE_LEARNING_SAVE, { tutorial_id: 't1' }, { toggleTutorialSave: { __typename: 'TutorialSaveResult', tutorial_id: 't1', saved, save_count } });
const rateMock = (helpful: boolean | null, helpful_count: number, not_helpful_count: number) =>
  answer(RATE_LEARNING, { tutorial_id: 't1', helpful }, { rateTutorial: { __typename: 'TutorialRatingResult', tutorial_id: 't1', helpful, helpful_count, not_helpful_count } });

const openMenu = async () => {
  fireEvent.click(await screen.findByTestId('learning-more-t1-button'));
  return screen.findByRole('menu');
};
const pick = async (action: string) => {
  await openMenu();
  fireEvent.click(screen.getByTestId(`learning-menu-${action}`));
};

const share = vi.fn();
const writeText = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(HTMLMediaElement.prototype.play).mockResolvedValue(undefined);
  h.shareUrl.mockResolvedValue(LINK);
  share.mockResolvedValue(undefined);
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

describe('like', () => {
  it('shows at once and keeps the server\'s own count', async () => {
    renderLearnings([...page(), answer(TOGGLE_LEARNING_LIKE, { tutorial_id: 't1' }, { toggleTutorialLike: { __typename: 'TutorialLikeResult', tutorial_id: 't1', liked: true, like_count: 9 } })]);
    fireEvent.click(await screen.findByTestId('learning-like-t1-button'));
    expect(screen.getByTestId('learning-like-t1')).toHaveTextContent('5');
    await waitFor(() => expect(screen.getByTestId('learning-like-t1')).toHaveTextContent('9'));
  });

  it('goes back when it fails', async () => {
    renderLearnings([...page(), failure(TOGGLE_LEARNING_LIKE)]);
    fireEvent.click(await screen.findByTestId('learning-like-t1-button'));
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't update your like. Try again."));
    expect(screen.getByTestId('learning-like-t1')).toHaveTextContent('4');
  });
});

describe('share', () => {
  const counted = () => answer(RECORD_LEARNING_SHARE, { tutorial_id: 't1' }, { recordTutorialShare: { __typename: 'TutorialActivityResult', tutorial_id: 't1', count: 2 } });

  it('hands out the tracked link and counts it', async () => {
    const mock = counted() as unknown as { result: ReturnType<typeof vi.fn> };
    renderLearnings([...page(), mock as never]);
    fireEvent.click(await screen.findByTestId('learning-share-t1-button'));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'Join a pod', text: 'Watch "Join a pod" on Duncit', url: LINK }));
    expect(h.shareUrl).toHaveBeenCalledWith('TUTORIAL', 't1', expect.stringContaining('/learnings?v=t1'));
    await waitFor(() => expect(mock.result).toHaveBeenCalledTimes(1));
  });

  it('copies the link where there is no share sheet', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    renderLearnings([...page(), counted()]);
    fireEvent.click(await screen.findByTestId('learning-share-t1-button'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`Watch "Join a pod" on Duncit ${LINK}`));
    expect(h.success).toHaveBeenCalledWith('Link copied');
  });

  it('counts nothing when the sheet is closed, and speaks up only for a real failure', async () => {
    const mock = counted() as unknown as { result: ReturnType<typeof vi.fn> };
    renderLearnings([...page(), mock as never]);
    share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
    fireEvent.click(await screen.findByTestId('learning-share-t1-button'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    share.mockRejectedValueOnce(new Error('broken'));
    fireEvent.click(screen.getByTestId('learning-share-t1-button'));
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't share this learning."));
    expect(h.error).toHaveBeenCalledTimes(1);
    expect(mock.result).not.toHaveBeenCalled();
  });

  it('never bothers the person who shared when only the count fails', async () => {
    renderLearnings([...page(), failure(RECORD_LEARNING_SHARE)]);
    fireEvent.click(await screen.findByTestId('learning-share-t1-button'));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(h.error).not.toHaveBeenCalled();
  });
});

describe('the three-dot menu', () => {
  it('offers what Support has switched on', async () => {
    renderLearnings(page([card()], { allow_download: true, allow_report: false, allow_share: false, allow_comments: false }));
    await waitFor(() => expect(screen.queryByTestId('learning-share-t1')).toBeNull());
    expect(screen.queryByTestId('learning-comments-t1')).toBeNull();
    const menu = await openMenu();
    expect(within(menu).getByText('Download')).toBeInTheDocument();
    expect(within(menu).queryByText('Report')).toBeNull();
  });

  it('saves, and takes the save back when it fails', async () => {
    renderLearnings([...page(), saveMock(true, 7)]);
    await pick('save');
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Saved to your learnings'));
    await openMenu();
    expect(screen.getByTestId('learning-menu-save')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('learning-menu-save')).toHaveTextContent('Remove from saved');
  });

  it('says so when a save fails, and the menu goes back', async () => {
    renderLearnings([...page(), failure(TOGGLE_LEARNING_SAVE)]);
    await pick('save');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't update your saved learnings. Try again."));
    await openMenu();
    expect(screen.getByTestId('learning-menu-save')).toHaveAttribute('aria-checked', 'false');
  });

  it('answers helpful, switches the answer and takes it back', async () => {
    renderLearnings([...page(), rateMock(true, 8, 1), rateMock(false, 7, 2), rateMock(null, 7, 1)]);
    await pick('helpful');
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Thanks for your feedback'));
    await openMenu();
    expect(screen.getByTestId('learning-menu-helpful')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByTestId('learning-menu-notHelpful'));
    await waitFor(() => expect(h.success).toHaveBeenCalledTimes(2));
    await openMenu();
    expect(screen.getByTestId('learning-menu-helpful')).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByTestId('learning-menu-notHelpful'));
    await openMenu();
    await waitFor(() => expect(screen.getByTestId('learning-menu-notHelpful')).toHaveAttribute('aria-checked', 'false'));
    // Taking an answer back is not feedback to thank for.
    expect(h.success).toHaveBeenCalledTimes(2);
  });

  it('puts the answer back when it cannot be saved', async () => {
    renderLearnings([...page(), failure(RATE_LEARNING)]);
    await pick('notHelpful');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't save your answer. Try again."));
    await openMenu();
    expect(screen.getByTestId('learning-menu-notHelpful')).toHaveAttribute('aria-checked', 'false');
  });

  it('marks the video watched by hand, and closes that off afterwards', async () => {
    renderLearnings([
      ...page(),
      answer(MARK_LEARNING_WATCHED, { tutorial_id: 't1', manual: true }, { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 't1', watched: true, view_count: 31 } }),
    ]);
    await pick('watched');
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Marked as watched'));
    fireEvent.click(screen.getByTestId('learning-more-text-t1'));
    expect(screen.getByTestId('learning-watched-t1')).toBeInTheDocument();
    await openMenu();
    expect(screen.getByTestId('learning-menu-watched')).toHaveAttribute('aria-disabled', 'true');
  });

  it('says so when marking it fails', async () => {
    renderLearnings([...page(), failure(MARK_LEARNING_WATCHED)]);
    await pick('watched');
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't mark it as watched. Try again."));
    expect(screen.queryByTestId('learning-watched-t1')).toBeNull();
  });

  it('downloads the file the server names', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderLearnings([
      ...page([card()], { allow_download: true }),
      answer(DOWNLOAD_LEARNING, { tutorial_id: 't1' }, { downloadTutorial: { __typename: 'TutorialDownload', tutorial_id: 't1', url: 'https://x.test/a.mp4?ik-attachment=true', file_name: 'Join-a-pod.mp4' } }),
    ]);
    await waitFor(async () => {
      await pick('download');
    });
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const link = click.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(link.href).toBe('https://x.test/a.mp4?ik-attachment=true');
    expect(link.download).toBe('Join-a-pod.mp4');
    expect(document.querySelector('a[download]')).toBeNull();
    click.mockRestore();
  });

  it('says so when the download is refused', async () => {
    renderLearnings([...page([card()], { allow_download: true }), failure(DOWNLOAD_LEARNING)]);
    await waitFor(async () => {
      await pick('download');
    });
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't download this video."));
  });

  it('shows the video\'s numbers', async () => {
    renderLearnings(page());
    await pick('insights');
    expect(await screen.findByTestId('learning-insight-views')).toHaveTextContent('30');
    expect(screen.getByTestId('learning-insight-helpful')).toHaveTextContent('7');
    expect(screen.getByTestId('learning-insight-saves')).toHaveTextContent('6');
  });

  it('opens the report form for this video', async () => {
    renderLearnings(page());
    await pick('report');
    expect(await screen.findByText('Report this video')).toBeInTheDocument();
  });

  it('opens the comments', async () => {
    renderLearnings(page());
    fireEvent.click(await screen.findByTestId('learning-comments-t1-button'));
    expect(await screen.findByTestId('learning-comments')).toBeInTheDocument();
  });
});
