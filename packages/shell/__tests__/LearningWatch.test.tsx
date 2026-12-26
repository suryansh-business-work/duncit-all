/**
 * The shared Learning watch view as a console mounts it: its list query through
 * useLearningList, then LearningWatch — the loading, empty and failed states,
 * the playlist (watched marks, done / left, Next, Show more) and what the
 * viewer played and watched, told to the server once each.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MemoryRouter } from 'react-router';
import { useQuery } from '@apollo/client/react';
import LearningWatch, { type LearningWatchCopy, type LearningWatchProps } from '../src/learning-player/LearningWatch';
import { LEARNING_LOGGER } from '../src/learning-player/learning';
import { LEARNING_PAGE_SIZE } from '../src/learning-player/queries';
import type { LearningVideo, LearningVideoPage } from '../src/learning-player/types';

import { useLearningList } from '../src/learning-player/useLearningList';
import {
  learningRow,
  playerVideo,
  renderWithLearningApollo,
  setReadOnly,
  STAY_PENDING,
  type ScriptedAnswer,
  type SentOperation,
} from './helpers/learningApollo';

const CONSOLE_LEARNINGS = gql`
  query ConsoleLearnings($page: Int, $page_size: Int) {
    tutorials(page: $page, page_size: $page_size) {
      rows {
        id
        title
        description
        language
        video_url
        thumbnail_url
        duration_sec
        watched_by_me
        audio_versions {
          language
          video_url
        }
        chapters {
          start_sec
          title
        }
      }
      page
      has_more
    }
  }
`;

interface ConsoleLearningsData {
  tutorials: LearningVideoPage<LearningVideo>;
}

const COPY: LearningWatchCopy = {
  heading: 'Videos',
  nowPlaying: 'Now playing',
  showMore: 'Show more videos',
  loading: 'Loading videos',
  empty: 'No videos here yet.',
  progress: ({ done, remaining }) => `${done} done, ${remaining} left`,
  chapters: 'Chapters',
};

/** A console's list page, as the Partners app and the Learning console build theirs. */
function ConsoleLearningPage() {
  const { data, loading, error, refetch, fetchMore } = useQuery<ConsoleLearningsData>(CONSOLE_LEARNINGS, {
    variables: { page: 1, page_size: LEARNING_PAGE_SIZE },
  });
  const list = useLearningList({
    current: data?.tutorials,
    loading,
    error,
    refetch,
    fetchPage: (page) =>
      fetchMore({
        variables: { page },
        updateQuery: (previous, { fetchMoreResult }) => ({
          tutorials: { ...fetchMoreResult.tutorials, rows: [...previous.tutorials.rows, ...fetchMoreResult.tutorials.rows] },
        }),
      }),
  });
  return <LearningWatch list={list} copy={COPY} />;
}

const row = (id: string, over: Record<string, unknown> = {}) => learningRow(id, { chapters: [], ...over });
const page = (rows: unknown[], hasMore = false, pageNo = 1) => ({
  tutorials: { __typename: 'TutorialPage', rows, page: pageNo, has_more: hasMore },
});

const WATCHED = { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 'x', watched: true } };
const BASE: Record<string, ScriptedAnswer> = {
  LearningCaptions: { videoCaptions: [] },
  RecordLearningPlay: { recordTutorialPlay: { __typename: 'TutorialActivityResult', tutorial_id: 'x' } },
  MarkLearningWatched: WATCHED,
  ReportLearningHeartbeat: { reportLearningHeartbeat: { __typename: 'LearningHeartbeatResult', completed: false, watched_pct: 0, position_sec: 0 } },
};

const mount = (answers: Record<string, ScriptedAnswer>, sent: SentOperation[] = []) =>
  renderWithLearningApollo(<ConsoleLearningPage />, { ...BASE, ...answers }, sent);

const videoEl = () => playerVideo(screen.getByTestId('learning-player'));
const sentNamed = (sent: SentOperation[], name: string) => sent.filter((operation) => operation.name === name);

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LearningWatch — states', () => {
  it('holds the player and playlist places while the videos load', async () => {
    mount({ ConsoleLearnings: STAY_PENDING });

    expect(await screen.findByRole('status', { name: 'Loading videos' })).toBeTruthy();
  });

  it("says so in the console's words when the list is empty", async () => {
    mount({ ConsoleLearnings: page([]) });

    expect(await screen.findByText('No videos here yet.')).toBeTruthy();
  });

  it('offers a retry when the videos fail to load, and shows them once it works', async () => {
    let calls = 0;
    mount({
      ConsoleLearnings: () => {
        calls += 1;
        return calls === 1 ? new Error('Network down') : page([row('h1')]);
      },
    });

    expect(await screen.findByText("We couldn't load learnings.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Video h1' })).toBeTruthy();
  });
});

describe('LearningWatch — playlist', () => {
  const rows = [row('a', { watched_by_me: true }), row('b'), row('c', { duration_sec: 3725 })];

  it('lists every video with its length, marks the watched ones and counts done and left', async () => {
    mount({ ConsoleLearnings: page(rows) });
    const list = await screen.findByRole('list', { name: 'Videos' });

    expect(screen.getByTestId('learning-progress').textContent).toBe('1 done, 2 left');
    expect(within(list).getByText('Now playing')).toBeTruthy();
    expect(within(list).getByText('2:05')).toBeTruthy();
    expect(within(list).getByText('1:02:05')).toBeTruthy();
    expect(screen.getByTestId('learning-watched-a')).toBeTruthy();
    expect(screen.queryByTestId('learning-watched-b')).toBeNull();
  });

  it('plays the video picked from the list, and Next moves on until the last one', async () => {
    mount({ ConsoleLearnings: page(rows) });
    fireEvent.click(await screen.findByText('Video b'));

    expect(await screen.findByRole('heading', { name: 'Video b' })).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Videos' })).getAllByRole('button')[1]?.getAttribute('aria-current')).toBe('true');
    expect(videoEl().autoplay).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Next video' }));
    expect(await screen.findByRole('heading', { name: 'Video c' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next video' })).toHaveProperty('disabled', true);
  });

  it("shows the playing video's chapters under the console's heading", async () => {
    mount({
      ConsoleLearnings: page([row('a', { chapters: [{ __typename: 'TutorialChapter', start_sec: 0, title: 'Find the lead' }] })]),
    });

    const chapters = await screen.findByRole('list', { name: 'Chapters' });
    expect(within(chapters).getByText('Find the lead')).toBeTruthy();
  });

  it('adds the next page under the list', async () => {
    const sent: SentOperation[] = [];
    mount({ ConsoleLearnings: (vars) => (vars.page === 2 ? page([row('d')], false, 2) : page([row('a')], true)) }, sent);
    fireEvent.click(await screen.findByRole('button', { name: 'Show more videos' }));

    const list = screen.getByRole('list', { name: 'Videos' });
    expect(await within(list).findByText('Video d')).toBeTruthy();
    expect(within(list).getByText('Video a')).toBeTruthy();
    expect(sentNamed(sent, 'ConsoleLearnings').at(-1)?.variables).toMatchObject({ page: 2, page_size: 30 });
    expect(screen.queryByRole('button', { name: 'Show more videos' })).toBeNull();
  });

  it('keeps the list, says so and logs why when the next page fails', async () => {
    const warn = vi.spyOn(LEARNING_LOGGER, 'warn');
    const notices: string[] = [];
    const listen = (event: Event) => notices.push((event as CustomEvent<{ message: string }>).detail.message);
    globalThis.addEventListener('duncit:notify', listen);
    mount({ ConsoleLearnings: (vars) => (vars.page === 2 ? new Error('Network down') : page([row('a')], true)) });
    fireEvent.click(await screen.findByRole('button', { name: 'Show more videos' }));

    await waitFor(() => expect(notices).toEqual(["We couldn't load learnings."]));
    expect(warn).toHaveBeenCalledWith('LearningPage', 'loadMore', { message: expect.stringContaining('Network down') });
    expect(within(screen.getByRole('list', { name: 'Videos' })).getByText('Video a')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Show more videos' })).toHaveProperty('disabled', false));
    globalThis.removeEventListener('duncit:notify', listen);
  });
});

describe('LearningWatch — what the viewer watched', () => {
  it('tells the server about the first play only, and marks the video watched once 90% has played', async () => {
    const sent: SentOperation[] = [];
    mount({ ConsoleLearnings: page([row('b'), row('c')]) }, sent);
    await screen.findByRole('heading', { name: 'Video b' });
    const video = videoEl();

    fireEvent.play(video);
    fireEvent.play(video);
    await waitFor(() => expect(sentNamed(sent, 'RecordLearningPlay')).toHaveLength(1));
    expect(sentNamed(sent, 'RecordLearningPlay')[0]?.variables).toEqual({ tutorial_id: 'b' });

    setReadOnly(video, 'duration', 100);
    fireEvent.loadedMetadata(video);
    video.currentTime = 50;
    fireEvent.timeUpdate(video);
    expect(sentNamed(sent, 'MarkLearningWatched')).toEqual([]);

    video.currentTime = 95;
    fireEvent.timeUpdate(video);
    expect(await screen.findByTestId('learning-watched-b')).toBeTruthy();
    expect(screen.getByTestId('learning-progress').textContent).toBe('1 done, 1 left');

    fireEvent.ended(video);
    expect(sentNamed(sent, 'MarkLearningWatched')).toEqual([{ name: 'MarkLearningWatched', variables: { tutorial_id: 'b' } }]);
  });

  it('asks nothing for a video already watched', async () => {
    const sent: SentOperation[] = [];
    mount({ ConsoleLearnings: page([row('a', { watched_by_me: true })]) }, sent);
    await screen.findByRole('heading', { name: 'Video a' });

    fireEvent.ended(videoEl());

    expect(sentNamed(sent, 'MarkLearningWatched')).toEqual([]);
  });

  it('asks again on the next finish when marking it watched failed, and logs the failure', async () => {
    const warn = vi.spyOn(LEARNING_LOGGER, 'warn');
    let calls = 0;
    const sent: SentOperation[] = [];
    mount(
      {
        ConsoleLearnings: page([row('b')]),
        MarkLearningWatched: () => {
          calls += 1;
          return calls === 1 ? new Error('Try later') : WATCHED;
        },
      },
      sent,
    );
    await screen.findByRole('heading', { name: 'Video b' });

    fireEvent.ended(videoEl());
    await waitFor(() => expect(warn).toHaveBeenCalledWith('LearningPage', 'markWatched', { message: expect.stringContaining('Try later') }));
    expect(screen.queryByTestId('learning-watched-b')).toBeNull();

    fireEvent.ended(videoEl());

    expect(await screen.findByTestId('learning-watched-b')).toBeTruthy();
    expect(sentNamed(sent, 'MarkLearningWatched')).toHaveLength(2);
  });
});

/** The watch view over a list the page already has, as the Learning console's watch page mounts it. */
const mountList = (rows: unknown[], props: Partial<LearningWatchProps> = {}, answers: Record<string, ScriptedAnswer> = {}) =>
  renderWithLearningApollo(
    <MemoryRouter>
      <LearningWatch
        list={{ rows: rows as unknown as LearningVideo[], loading: false, retry: vi.fn(), hasMore: false, loadingMore: false, loadMore: vi.fn() }}
        copy={COPY}
        {...props}
      />
    </MemoryRouter>,
    { ...BASE, ...answers },
  );

describe('LearningWatch — a page that decides the video', () => {
  const rows = [row('a'), row('b'), row('c')];

  it('opens the video the page names and tells the page which one the viewer picks', async () => {
    const onNavigate = vi.fn();
    mountList(rows, { currentId: 'b', onNavigate });

    expect(await screen.findByRole('heading', { name: 'Video b' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('list', { name: 'Videos' })).getByText('Video c'));

    expect(onNavigate).toHaveBeenCalledWith('c');
    // The page decides: until it moves its address the video stays.
    expect(screen.getByRole('heading', { name: 'Video b' })).toBeTruthy();
  });

  it('moves on to the next video with the Next button, through the page', async () => {
    const onNavigate = vi.fn();
    mountList(rows, { currentId: 'a', onNavigate });
    await screen.findByRole('heading', { name: 'Video a' });

    fireEvent.click(screen.getByRole('button', { name: 'Next video' }));

    expect(onNavigate).toHaveBeenCalledWith('b');
  });

  it('offers Previous from the second video on, and goes back through the page', async () => {
    const onNavigate = vi.fn();
    mountList(rows, { currentId: 'b', onNavigate });
    await screen.findByRole('heading', { name: 'Video b' });

    fireEvent.click(screen.getByRole('button', { name: 'Previous video' }));

    expect(onNavigate).toHaveBeenCalledWith('a');
  });

  it('draws the page\'s own sidebar instead of the playlist, or no column at all', async () => {
    mountList(rows, { sidebar: <p>Page sidebar</p> });
    expect(await screen.findByText('Page sidebar')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Videos' })).toBeNull();
    cleanup();

    mountList(rows, { sidebar: null });
    await screen.findByRole('heading', { name: 'Video a' });
    expect(screen.queryByRole('list', { name: 'Videos' })).toBeNull();
  });

  it('leaves the title to a page that draws its own, and draws what it puts below the player', async () => {
    mountList(rows, { below: <p>Page header and comments</p> });

    expect(await screen.findByText('Page header and comments')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Video a' })).toBeNull();
  });

  it('shows views, likes and comments under the title, as short numbers', async () => {
    mountList(rows, { stats: { views: 1200, likes: 34, comments: 1 } });

    expect(await screen.findByRole('listitem', { name: '1200 views' })).toHaveTextContent('1.2K');
    expect(screen.getByRole('listitem', { name: '34 likes' })).toHaveTextContent('34');
    expect(screen.getByRole('listitem', { name: '1 comment' })).toHaveTextContent('1');
  });

  it('starts at the second a link names', async () => {
    mountList(rows, { startAt: 30 });
    await screen.findByRole('heading', { name: 'Video a' });
    const video = videoEl();

    setReadOnly(video, 'duration', 125);
    fireEvent.loadedMetadata(video);

    expect(video.currentTime).toBe(30);
  });

  it('draws the tabs the page adds under the player, and switches between them', async () => {
    mountList(rows, { extraTabs: [{ key: 'comments', label: 'Comments', content: <p>The comment thread</p> }, { key: 'ask', label: 'Ask AI', content: <p>The AI chat</p> }] });

    expect(await screen.findByText('The comment thread')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Ask AI' }));
    expect(screen.getByText('The AI chat')).toBeTruthy();
    expect(screen.queryByText('The comment thread')).toBeNull();
  });
});

describe('LearningWatch — on a phone', () => {
  const rows = [row('a'), row('b')];
  const COMMENTS = { key: 'comments', label: 'Comments', content: <p>The comment thread</p> };

  beforeEach(() => {
    // MUI reads the screen through matchMedia; every query matches here, so the layout is the narrow one.
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("puts the playlist first among the page's tabs instead of beside the player", async () => {
    mountList(rows, { extraTabs: [COMMENTS] });

    expect(await screen.findByRole('tab', { name: 'Videos' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Comments' })).toBeTruthy();
    expect(screen.getAllByRole('list', { name: 'Videos' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('tab', { name: 'Comments' }));
    expect(screen.getByText('The comment thread')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Videos' })).toBeNull();
  });

  it('keeps the playlist as its own block when the page adds no tabs', async () => {
    mountList(rows);

    expect(await screen.findByRole('list', { name: 'Videos' })).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it("leaves a page's own sidebar in place and adds only the page's tabs", async () => {
    mountList(rows, { sidebar: <p>Page sidebar</p>, extraTabs: [COMMENTS] });

    expect(await screen.findByText('Page sidebar')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Comments' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Videos' })).toBeNull();
  });
});

describe('LearningWatch — what the server says is done', () => {
  const DONE = { reportLearningHeartbeat: { __typename: 'LearningHeartbeatResult', completed: true, watched_pct: 100, position_sec: 125 } };

  it('ticks the video in the playlist and tells the page, once the server says it is completed', async () => {
    const onCompleted = vi.fn();
    mountList([row('a'), row('b')], { onCompleted }, { ReportLearningHeartbeat: DONE });
    await screen.findByRole('heading', { name: 'Video a' });
    expect(screen.queryByTestId('learning-watched-a')).toBeNull();

    fireEvent.ended(videoEl());

    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
    expect(onCompleted).toHaveBeenCalledWith('a');
    expect(await screen.findByTestId('learning-watched-a')).toBeTruthy();
  });

  it('fetches the first bytes of the next video once this one has started', async () => {
    mountList([row('a'), row('b')]);
    await screen.findByRole('heading', { name: 'Video a' });
    expect(screen.queryByTestId('learning-preload')).toBeNull();

    fireEvent.play(videoEl());

    expect(await screen.findByTestId('learning-preload')).toHaveAttribute('src', 'https://cdn.test/b.mp4');
    expect(screen.getByTestId('learning-preload')).toHaveAttribute('preload', 'metadata');
  });
});

describe('LearningWatch — theater and the next video', () => {
  const rows = [row('a'), row('b')];
  const COMMENTS = { key: 'comments', label: 'Comments', content: <p>The comment thread</p> };
  const layout = () => screen.getByTestId('learning-player').closest('[data-theater]');

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('gives the video the whole width with the T key and back, without remounting it', async () => {
    mountList(rows);
    await screen.findByRole('list', { name: 'Videos' });
    const video = videoEl();
    expect(layout()?.getAttribute('data-theater')).toBe('false');

    fireEvent.keyDown(screen.getByTestId('learning-player'), { key: 't' });
    expect(layout()?.getAttribute('data-theater')).toBe('true');
    expect(videoEl()).toBe(video);

    fireEvent.keyDown(screen.getByTestId('learning-player'), { key: 't' });
    expect(layout()?.getAttribute('data-theater')).toBe('false');
  });

  it('names the next video on a phone and opens the playlist tab from it', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    mountList(rows, { extraTabs: [COMMENTS] });
    fireEvent.click(await screen.findByRole('tab', { name: 'Comments' }));
    expect(screen.queryByRole('list', { name: 'Videos' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Next video: Video b/ }));

    expect(screen.getByRole('list', { name: 'Videos' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Videos' }).getAttribute('aria-selected')).toBe('true');
  });

  it('names the next video in the chosen language, and still opens its own row', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    const hindi = { id: 'b-hi', language: 'hi', title: 'वीडियो बी', video_url: 'https://cdn.test/b-hi.mp4', thumbnail_url: 'https://cdn.test/b-hi.jpg', duration_sec: 130, chapters: [], renditions: [] };
    const onNavigate = vi.fn();
    mountList([row('a'), row('b', { language_versions: [hindi] })], { extraTabs: [COMMENTS], language: 'hi', onNavigate });

    fireEvent.click(await screen.findByRole('button', { name: /Next video: वीडियो बी/ }));
    fireEvent.click(within(screen.getByRole('list', { name: 'Videos' })).getByText('Video b'));

    expect(onNavigate).toHaveBeenCalledWith('b');
  });

  it('offers only the playlist on the last video', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    mountList(rows, { extraTabs: [COMMENTS], currentId: 'b' });

    expect((await screen.findByTestId('learning-next-strip')).textContent).toBe('Open the playlist');
  });
});
