import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gql } from '@apollo/client';
import { captionsMock, card, feedErrorMock, feedMock, optionsMock, page, renderLearnings, topicsMock } from './testkit';

const where = () => screen.getByTestId('where').textContent;

beforeEach(() => {
  vi.mocked(HTMLMediaElement.prototype.play).mockReset().mockResolvedValue(undefined);
  vi.mocked(HTMLMediaElement.prototype.pause).mockReset();
});

// The server's public flag list, as the real useFeatureFlag asks for it.
const tutorialsOff = () => ({
  request: {
    query: gql`
      query PublicFeatureFlags {
        publicFeatureFlags {
          key
          enabled
        }
      }
    `,
  },
  result: {
    data: { publicFeatureFlags: [{ __typename: 'PublicFeatureFlag', key: 'support_tutorials', enabled: false }] },
  },
});

describe('the Tutorials switch', () => {
  it('shows the switched-off notice instead of the reel once the server says Tutorials is off', async () => {
    renderLearnings([tutorialsOff(), ...page()]);
    expect(await screen.findByTestId('support-feature-off')).toHaveTextContent(
      'This option is switched off for now. Please use another way to reach us from Support.',
    );
    expect(screen.queryByTestId('learnings-page')).toBeNull();
    expect(screen.getByTestId('support-shell-title')).toHaveTextContent('Learnings');
  });

  it('shows the reel while Tutorials is on', async () => {
    renderLearnings(page());
    expect(await screen.findByTestId('learnings-feed')).toBeInTheDocument();
    expect(screen.queryByTestId('support-feature-off')).toBeNull();
  });
});

describe('the toolbar', () => {
  it('goes back to where the member came from', async () => {
    renderLearnings(page());
    fireEvent.click(await screen.findByTestId('learnings-header-back'));
    expect(await screen.findByText('the menu')).toBeInTheDocument();
  });

  it('keeps the search shut until asked for, and drops it when it is shut again', async () => {
    const asked: Record<string, unknown>[] = [];
    renderLearnings([feedMock([card()], asked), topicsMock(), optionsMock(), captionsMock()]);
    const open = await screen.findByTestId('learnings-open-search');
    expect(screen.queryByTestId('learnings-search-input')).toBeNull();
    expect(open).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(open);
    fireEvent.change(screen.getByTestId('learnings-search-input'), { target: { value: '  refund ' } });
    await waitFor(() => expect(where()).toBe('/learnings?q=refund'));
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ search: 'refund' }));
    // The space the member is still typing after is theirs to keep.
    expect(screen.getByTestId('learnings-search-input')).toHaveValue('  refund ');
    fireEvent.click(screen.getByTestId('learnings-open-search'));
    await waitFor(() => expect(where()).toBe('/learnings'));
    expect(screen.queryByTestId('learnings-search-input')).toBeNull();
  });

  it('clears what was typed without closing the search', async () => {
    renderLearnings(page(), '/learnings?q=refund');
    expect(await screen.findByTestId('learnings-search-input')).toHaveValue('refund');
    fireEvent.click(screen.getByTestId('learnings-search-clear'));
    await waitFor(() => expect(where()).toBe('/learnings'));
    expect(screen.getByTestId('learnings-search-input')).toHaveValue('');
  });

  it('filters by topic, and hides the row when there is no topic to pick', async () => {
    renderLearnings(page());
    fireEvent.click(await screen.findByTestId('learnings-topic-joining'));
    await waitFor(() => expect(where()).toBe('/learnings?topic=joining'));
    expect(screen.getByTestId('learnings-topic-joining')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('learnings-topic-all'));
    await waitFor(() => expect(where()).toBe('/learnings'));
  });

  it('shows no topic row when Support has no topics', async () => {
    renderLearnings([feedMock([card()]), topicsMock([]), optionsMock(), captionsMock()]);
    await screen.findByTestId('learnings-feed');
    expect(screen.queryByTestId('learnings-topic-all')).toBeNull();
  });
});

describe('the filter sheet', () => {
  it('sets language and what to show, counts them on its button and clears them', async () => {
    const asked: Record<string, unknown>[] = [];
    renderLearnings([feedMock([card()], asked), topicsMock(), optionsMock(), captionsMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Filters' }));
    fireEvent.click(await screen.findByTestId('learnings-lang-hi'));
    await waitFor(() => expect(where()).toBe('/learnings?lang=hi'));
    fireEvent.click(screen.getByTestId('learnings-show-saved'));
    await waitFor(() => expect(where()).toBe('/learnings?lang=hi&show=saved'));
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ language: 'hi', saved: true, unwatched: null }));
    expect(screen.getByTestId('learnings-show-saved')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Filters, 2 on')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('learnings-filter-clear'));
    await waitFor(() => expect(where()).toBe('/learnings'));
    expect(screen.getByTestId('learnings-filter-clear')).toBeDisabled();
    fireEvent.click(screen.getByTestId('learnings-filter-apply'));
    await waitFor(() => expect(screen.queryByTestId('learnings-lang-hi')).toBeNull());
  });
});

describe('a filter change', () => {
  it('asks the server once, even when the answer is immediate', async () => {
    const asked: Record<string, unknown>[] = [];
    renderLearnings([feedMock([card()], asked), topicsMock(), optionsMock(), captionsMock()]);
    const chip = await screen.findByTestId('learnings-topic-joining');
    const before = asked.length;
    // Outside act, as a browser does it: the URL's transition is free to interleave with the answer.
    const env = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    chip.click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    env.IS_REACT_ACT_ENVIRONMENT = true;
    expect(where()).toBe('/learnings?topic=joining');
    expect(asked.slice(before).map((variables) => variables.topic)).toEqual(['joining']);
  });
});

describe('what the page shows', () => {
  it('explains the page when there is nothing yet, and offers no filters to clear', async () => {
    renderLearnings(page([]));
    expect(await screen.findByText('No learnings here yet')).toBeInTheDocument();
    expect(screen.getByTestId('empty-state-hint')).toHaveTextContent('Short videos that show you how Duncit works');
    expect(screen.queryByTestId('empty-state-action')).toBeNull();
  });

  it('offers to clear the filters when they leave nothing', async () => {
    renderLearnings(page([]), '/learnings?lang=hi&topic=joining');
    expect(await screen.findByTestId('empty-state-hint')).toHaveTextContent('Try another topic');
    fireEvent.click(screen.getByTestId('empty-state-action'));
    await waitFor(() => expect(where()).toBe('/learnings'));
  });

  it('can be tried again after a failure', async () => {
    renderLearnings([feedErrorMock(), feedMock([card()]), topicsMock(), optionsMock(), captionsMock()]);
    const failure = await screen.findByTestId('learnings-error');
    fireEvent.click(within(failure).getByRole('button'));
    expect(await screen.findByTestId('learning-card-t1')).toBeInTheDocument();
  });

  it('asks the server to lead with the video a shared link names', async () => {
    const asked: Record<string, unknown>[] = [];
    renderLearnings([feedMock([card(), card({ id: 't2', title: 'Host a pod' })], asked), topicsMock(), optionsMock(), captionsMock()], '/learnings?v=t2');
    await screen.findByTestId('learning-card-t2');
    expect(asked[0]).toMatchObject({ focus: 't2', page: 1 });
    const cards = screen.getAllByTestId(/^learning-card-/).map((node) => node.dataset.testid);
    expect(cards).toEqual(['learning-card-t2', 'learning-card-t1']);
  });
});

/** The elements a media method was last called on. */
const videosOf = (method: 'play' | 'pause') =>
  (vi.mocked(HTMLMediaElement.prototype[method]).mock.instances as unknown as HTMLVideoElement[]).map((video) => video.dataset.testid);

describe('the reel', () => {
  const three = () => ['t1', 't2', 't3'].map((id) => card({ id, title: `Video ${id}` }));
  const scrollTo = (index: number) => {
    const feed = screen.getByTestId('learnings-feed');
    Object.defineProperty(feed, 'clientHeight', { value: 500, configurable: true });
    feed.scrollTop = index * 500;
    fireEvent.scroll(feed);
  };

  it('plays the video that is scrolled to and pauses the one before it', async () => {
    renderLearnings(page(three()));
    await screen.findByTestId('learnings-feed');
    expect(videosOf('play').at(-1)).toBe('learning-video-t1');
    scrollTo(1);
    await waitFor(() => expect(videosOf('play').at(-1)).toBe('learning-video-t2'));
    expect(videosOf('pause')).toContain('learning-video-t1');
  });

  it('loads only the videos near the one on screen, and the rest when they come near', async () => {
    renderLearnings(page(['t1', 't2', 't3', 't4', 't5'].map((id) => card({ id }))));
    const far = await screen.findByTestId('learning-video-t5');
    expect(far).not.toHaveAttribute('src');
    expect(far).toHaveAttribute('preload', 'none');
    scrollTo(4);
    await waitFor(() => expect(far).toHaveAttribute('src', expect.stringContaining('a.mp4')));
    expect(screen.getByTestId('learning-video-t1')).not.toHaveAttribute('src');
  });

  it('steps with the previous and next buttons, stopping at both ends', async () => {
    renderLearnings(page(three()));
    const feed = await screen.findByTestId('learnings-feed');
    feed.scrollTo = vi.fn() as never;
    Object.defineProperty(feed, 'clientHeight', { value: 500, configurable: true });
    expect(screen.getByTestId('learnings-previous')).toBeDisabled();
    fireEvent.click(screen.getByTestId('learnings-next'));
    expect(feed.scrollTo).toHaveBeenCalledWith({ top: 500, behavior: 'smooth' });
    scrollTo(2);
    await waitFor(() => expect(screen.getByTestId('learnings-next')).toBeDisabled());
    fireEvent.click(screen.getByTestId('learnings-previous'));
    expect(feed.scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'smooth' });
  });

  it('loads more as the end comes near', async () => {
    const asked: Record<string, unknown>[] = [];
    renderLearnings([feedMock(three(), asked, true), topicsMock(), optionsMock(), captionsMock()]);
    await screen.findByTestId('learnings-feed');
    scrollTo(1);
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ page: 2, focus: null }));
  });

  it('keeps the videos it has when the next page cannot be read, and stops asking', async () => {
    const asked: Record<string, unknown>[] = [];
    const first = { ...feedMock(three(), asked, true), maxUsageCount: 1 };
    renderLearnings([first, feedErrorMock(), topicsMock(), optionsMock(), captionsMock()]);
    await screen.findByTestId('learnings-feed');
    scrollTo(1);
    await waitFor(() => expect(screen.queryByLabelText('Loading more learnings')).toBeNull());
    scrollTo(2);
    expect(screen.getAllByTestId(/^learning-card-/)).toHaveLength(3);
    expect(screen.queryByTestId('learnings-error')).toBeNull();
  });

  it('ignores a scroll before the list has a height', async () => {
    renderLearnings(page(three()));
    fireEvent.scroll(await screen.findByTestId('learnings-feed'));
    expect(screen.getByTestId('learnings-previous')).toBeDisabled();
  });
});
