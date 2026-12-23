import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import LearningPage from '.';
import { partnerUser, renderWithProviders } from '../../__tests__/render';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../__tests__/groupC-link';
import { ACTIVE_STUDIO_KEY } from '../../components/studio/useActiveStudio';

const learning = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'Tutorial',
  id,
  title: `Video ${id}`,
  description: `How ${id} works`,
  language: 'en',
  video_url: `https://cdn.test/${id}.mp4`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 125,
  watched_by_me: false,
  audio_versions: [],
  ...over,
});

const page = (rows: unknown[], hasMore = false, pageNo = 1) => ({
  tutorials: { __typename: 'TutorialPage', rows, page: pageNo, has_more: hasMore },
});

const WATCHED = { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 'x', watched: true } };

const BASE: Record<string, ScriptedAnswer> = {
  PublicFeatureFlags: { publicFeatureFlags: [{ __typename: 'FeatureFlag', key: 'is_product_visible', enabled: true }] },
  PartnerLearningCaptions: { videoCaptions: [] },
  RecordPartnerLearningPlay: { recordTutorialPlay: { __typename: 'TutorialActivityResult', tutorial_id: 'x' } },
  MarkPartnerLearningWatched: WATCHED,
};

const mount = (answers: Record<string, ScriptedAnswer>, roles = ['USER', 'VENUE_OWNER', 'HOST'], sent: SentOperation[] = [], route = '/learning') =>
  renderWithProviders(<LearningPage />, { user: partnerUser({ roles }), route, link: scriptedLink({ ...BASE, ...answers }, sent) });

const videoEl = () => {
  const video = screen.getByTestId('learning-player').querySelector('video');
  if (!video) throw new Error('the player has no video');
  return video;
};

/** The element's length, which jsdom never learns from a file. */
const giveLength = (video: HTMLVideoElement, seconds: number) => {
  Object.defineProperty(video, 'duration', { configurable: true, value: seconds });
  fireEvent.loadedMetadata(video);
};

const sentNamed = (sent: SentOperation[], name: string) => sent.filter((operation) => operation.name === name);

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LearningPage — studios', () => {
  it('opens on the studio the partner is working in, with one tab per studio they run', async () => {
    localStorage.setItem(ACTIVE_STUDIO_KEY, 'HOST');
    const sent: SentOperation[] = [];
    mount({ PartnerLearnings: (vars) => page([learning(`${String(vars.app)}-1`)]) }, undefined, sent);

    expect(await screen.findByRole('heading', { name: 'Video host-1' })).toBeTruthy();
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Host Studio');
    expect(sentNamed(sent, 'PartnerLearnings')[0]?.variables).toEqual({ app: 'host', page: 1, page_size: 30 });

    fireEvent.click(screen.getByRole('tab', { name: 'Venue Studio' }));

    expect(await screen.findByRole('heading', { name: 'Video venue-1' })).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/learning?studio=venue');
    expect(screen.getByRole('tabpanel')).toBeTruthy();
  });

  it('follows a studio named in the link over the one last worked in', async () => {
    localStorage.setItem(ACTIVE_STUDIO_KEY, 'HOST');
    mount({ PartnerLearnings: (vars) => page([learning(`${String(vars.app)}-1`)]) }, undefined, [], '/learning?studio=venue');

    expect(await screen.findByRole('heading', { name: 'Video venue-1' })).toBeTruthy();
  });

  it('shows no tabs to a partner who runs one studio', async () => {
    mount({ PartnerLearnings: page([learning('v1')]) }, ['USER', 'VENUE_OWNER']);

    expect(await screen.findByRole('heading', { name: 'Video v1' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });

  it('tells somebody with no studio where the videos will come from, and asks for none', async () => {
    const sent: SentOperation[] = [];
    mount({}, ['USER'], sent);

    expect(await screen.findByText('Learning videos show up here once you run a studio on Duncit.')).toBeTruthy();
    expect(sentNamed(sent, 'PartnerLearnings')).toEqual([]);
  });
});

describe('LearningPage — states', () => {
  it('holds the player and playlist places while the videos load', async () => {
    mount({ PartnerLearnings: STAY_PENDING }, ['USER', 'HOST']);

    expect(await screen.findByRole('status', { name: 'Loading videos' })).toBeTruthy();
  });

  it('says the videos are coming when the studio has none yet', async () => {
    mount({ PartnerLearnings: page([]) }, ['USER', 'HOST']);

    expect(await screen.findByText('Videos for this studio are coming soon.')).toBeTruthy();
  });

  it('offers a retry when the videos fail to load, and shows them once it works', async () => {
    let calls = 0;
    mount(
      {
        PartnerLearnings: () => {
          calls += 1;
          return calls === 1 ? new Error('Network down') : page([learning('h1')]);
        },
      },
      ['USER', 'HOST'],
    );

    expect(await screen.findByText("We couldn't load learnings.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Video h1' })).toBeTruthy();
  });
});

describe('LearningPage — playlist', () => {
  const rows = [learning('a', { watched_by_me: true }), learning('b'), learning('c', { duration_sec: 3725 })];

  it('lists every video with its length, marks the watched ones and counts done and left', async () => {
    mount({ PartnerLearnings: page(rows) }, ['USER', 'HOST']);
    const list = await screen.findByRole('list', { name: 'Videos' });

    expect(screen.getByTestId('learning-progress').textContent).toBe('1 done, 2 left');
    expect(within(list).getByText('Now playing')).toBeTruthy();
    expect(within(list).getByText('2:05')).toBeTruthy();
    expect(within(list).getByText('1:02:05')).toBeTruthy();
    expect(screen.getByTestId('learning-watched-a')).toBeTruthy();
    expect(screen.queryByTestId('learning-watched-b')).toBeNull();
  });

  it('plays the video picked from the list, and Next moves on until the last one', async () => {
    mount({ PartnerLearnings: page(rows) }, ['USER', 'HOST']);
    fireEvent.click(await screen.findByText('Video b'));

    expect(await screen.findByRole('heading', { name: 'Video b' })).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Videos' })).getAllByRole('button')[1]?.getAttribute('aria-current')).toBe('true');
    expect(videoEl().autoplay).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Next video' }));
    expect(await screen.findByRole('heading', { name: 'Video c' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next video' })).toHaveProperty('disabled', true);
  });

  it('adds the next page under the list', async () => {
    const sent: SentOperation[] = [];
    mount(
      { PartnerLearnings: (vars) => (vars.page === 2 ? page([learning('d')], false, 2) : page([learning('a')], true)) },
      ['USER', 'HOST'],
      sent,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Show more videos' }));

    const list = screen.getByRole('list', { name: 'Videos' });
    expect(await within(list).findByText('Video d')).toBeTruthy();
    expect(within(list).getByText('Video a')).toBeTruthy();
    expect(sentNamed(sent, 'PartnerLearnings').at(-1)?.variables).toMatchObject({ app: 'host', page: 2 });
    expect(screen.queryByRole('button', { name: 'Show more videos' })).toBeNull();
  });

  it('keeps the list and says so when the next page fails', async () => {
    const notices: string[] = [];
    const listen = (event: Event) => notices.push((event as CustomEvent<{ message: string }>).detail.message);
    globalThis.addEventListener('duncit:notify', listen);
    mount({ PartnerLearnings: (vars) => (vars.page === 2 ? new Error('Network down') : page([learning('a')], true)) }, ['USER', 'HOST']);
    const more = await screen.findByRole('button', { name: 'Show more videos' });
    fireEvent.click(more);

    await waitFor(() => expect(notices).toEqual(["We couldn't load learnings."]));
    expect(within(screen.getByRole('list', { name: 'Videos' })).getByText('Video a')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Show more videos' })).toHaveProperty('disabled', false));
    globalThis.removeEventListener('duncit:notify', listen);
  });
});

describe('LearningPage — what the partner watched', () => {
  it('tells the server about the first play only, and marks the video watched once 90% has played', async () => {
    const sent: SentOperation[] = [];
    mount({ PartnerLearnings: page([learning('b'), learning('c')]) }, ['USER', 'HOST'], sent);
    await screen.findByRole('heading', { name: 'Video b' });
    const video = videoEl();

    fireEvent.play(video);
    fireEvent.play(video);
    await waitFor(() => expect(sentNamed(sent, 'RecordPartnerLearningPlay')).toHaveLength(1));
    expect(sentNamed(sent, 'RecordPartnerLearningPlay')[0]?.variables).toEqual({ tutorial_id: 'b' });

    giveLength(video, 100);
    video.currentTime = 50;
    fireEvent.timeUpdate(video);
    expect(sentNamed(sent, 'MarkPartnerLearningWatched')).toEqual([]);

    video.currentTime = 95;
    fireEvent.timeUpdate(video);
    expect(await screen.findByTestId('learning-watched-b')).toBeTruthy();
    expect(screen.getByTestId('learning-progress').textContent).toBe('1 done, 1 left');

    fireEvent.ended(video);
    expect(sentNamed(sent, 'MarkPartnerLearningWatched')).toEqual([{ name: 'MarkPartnerLearningWatched', variables: { tutorial_id: 'b' } }]);
  });

  it('asks nothing for a video already watched', async () => {
    const sent: SentOperation[] = [];
    mount({ PartnerLearnings: page([learning('a', { watched_by_me: true })]) }, ['USER', 'HOST'], sent);
    await screen.findByRole('heading', { name: 'Video a' });

    fireEvent.ended(videoEl());

    expect(sentNamed(sent, 'MarkPartnerLearningWatched')).toEqual([]);
  });

  it('asks again on the next finish when marking it watched failed', async () => {
    let calls = 0;
    const sent: SentOperation[] = [];
    mount(
      {
        PartnerLearnings: page([learning('b')]),
        MarkPartnerLearningWatched: () => {
          calls += 1;
          return calls === 1 ? new Error('Try later') : WATCHED;
        },
      },
      ['USER', 'HOST'],
      sent,
    );
    await screen.findByRole('heading', { name: 'Video b' });

    fireEvent.ended(videoEl());
    await waitFor(() => expect(sentNamed(sent, 'MarkPartnerLearningWatched')).toHaveLength(1));
    await waitFor(() => expect(calls).toBe(1));
    expect(screen.queryByTestId('learning-watched-b')).toBeNull();

    // Let the failure land before the second finish.
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.ended(videoEl());

    expect(await screen.findByTestId('learning-watched-b')).toBeTruthy();
    expect(sentNamed(sent, 'MarkPartnerLearningWatched')).toHaveLength(2);
  });
});
