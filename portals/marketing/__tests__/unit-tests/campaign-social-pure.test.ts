import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import type { SocialIdea } from '../../src/pages/social-accounts-page/publish.queries';
import { mayPublishPosts, SOCIAL_CHANNELS, type SocialChannel } from '../../src/pages/campaigns/channels';
import { allPlaces, fixesOf, placesOf } from '../../src/pages/campaigns/social/notice/fixes';
import { figureTiles, freeAt, gapsOf, limitedWhy } from '../../src/pages/campaigns/social/overview/figures';
import { withFigures } from '../../src/pages/campaigns/social/overview/figure-columns';
import { useFigureFormat, type FigureFormat } from '../../src/pages/campaigns/social/overview/useFigureFormat';
import { useIsAhead } from '../../src/pages/campaigns/social/overview/useIsAhead';
import { countLinks, duplicated, linksOf, moved, put, without } from '../../src/pages/campaigns/social/posts/post-list';
import { postFromIdea, postFromPod, postFromReel } from '../../src/pages/campaigns/social/posts/post-sources';
import { awaitsReel, hasPostTypes, newPost, postProblems } from '../../src/pages/campaigns/social/posts/post-values';
import type { SocialMetric, SocialMetricGap } from '../../src/pages/campaigns/social/queries';
import { metricHint, metricLabel } from '../../src/pages/campaigns/social/social-copy';
import { doneText, firstTime, outcomeLabel, outcomeOf, questionOf, type Outcome } from '../../src/pages/campaigns/social/social-campaign-form/outcome';
import { useCampaignNumbers } from '../../src/pages/campaigns/rates';
import { figure, IMAGE, makeInsights, makeInsightsAccount, makePostInsights, NO_SAVES, noFigure } from '../mocks/social-campaigns.mock';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

afterEach(() => {
  vi.useRealTimers();
});

describe('the list of posts', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((text) => newPost({ text, id: `saved-${text}`, scheduled_at: '2099-01-01T00:00:00.000Z', idea_id: 'i1' }));
  const texts = (posts: readonly { text: string }[]) => posts.map(({ text }) => text);

  it('moves one a place earlier or later', () => {
    expect(texts(moved([a, b, c], 1, -1))).toEqual(['b', 'a', 'c']);
    expect(texts(moved([a, b, c], 1, 1))).toEqual(['a', 'c', 'b']);
  });

  it('copies one after itself, as a new post that goes out with the campaign', () => {
    const copied = duplicated([a, b], 0);
    expect(texts(copied)).toEqual(['a', 'a', 'b']);
    expect(copied[1]).toMatchObject({ id: '', scheduled_at: '', idea_id: 'i1' });
    expect(copied[1].key).not.toBe(a.key);
    expect(new Set(copied.map(({ key }) => key)).size).toBe(3);
  });

  it('leaves one out, and puts one back where it was or at the end', () => {
    expect(texts(without([a, b, c], b.key))).toEqual(['a', 'c']);
    expect(texts(put([a, b], { ...a, text: 'changed' }))).toEqual(['changed', 'b']);
    expect(texts(put([a, b], c))).toEqual(['a', 'b', 'c']);
  });

  it('counts each link once, wherever it is written', () => {
    const one = newPost({ text: 'https://duncit.com/a and https://duncit.com/a, https://duncit.com/b.', first_comment: 'https://duncit.com/c' });
    expect(linksOf(one)).toEqual(['https://duncit.com/a', 'https://duncit.com/b', 'https://duncit.com/c']);
    expect(countLinks([one, newPost({ text: 'https://duncit.com/a https://duncit.com/d' })])).toBe(4);
    expect(countLinks([newPost({ text: 'no link' })])).toBe(0);
  });
});

describe('a post', () => {
  it('says each thing it lacks once', () => {
    expect(postProblems(t, 'INSTAGRAM', newPost({ text: 'Join us', media: [IMAGE] }))).toEqual([]);
    expect(postProblems(t, 'YOUTUBE', newPost())).toEqual(['Write something or add an image or video', 'YouTube needs text', 'YouTube needs a video']);
  });

  it('made from a reel waits for its video wherever the network would show one', () => {
    const reel = newPost({ text: 'Run with us', reel_project_id: 'r1' });
    expect(SOCIAL_CHANNELS.filter((channel) => awaitsReel(channel, reel))).toEqual(['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE']);
    expect(awaitsReel('FACEBOOK', { ...reel, media: [IMAGE] })).toBe(false);
    expect(awaitsReel('FACEBOOK', newPost({ text: 'Run with us' }))).toBe(false);
  });

  it('shows in more ways than one on Instagram alone', () => {
    expect(SOCIAL_CHANNELS.filter(hasPostTypes)).toEqual(['INSTAGRAM']);
  });
});

describe('a post started from something', () => {
  const idea: SocialIdea = { id: 'i1', title: 'Run club', caption: 'Join us', hashtags: ['run', 'pune'], platforms: ['X'], format: 'TEXT', why: null, brief: null, status: 'NEW', created_at: null };

  it('takes an idea’s caption and tags, and remembers the idea', () => {
    expect(postFromIdea(idea)).toMatchObject({ text: 'Join us\n\n#run #pune', idea_id: 'i1', id: '' });
  });

  it('takes a reel’s words for its network, else whatever was written first, else its name', () => {
    const reel = { id: 'r1', name: 'Sunday run', variants: [{ platform: 'X' as const, caption: 'For X', hashtags: [] }, { platform: 'INSTAGRAM' as const, caption: 'For Instagram', hashtags: ['run'] }] };
    expect(postFromReel('INSTAGRAM', reel)).toMatchObject({ text: 'For Instagram\n\n#run', post_type: 'REEL', reel_project_id: 'r1', media: [] });
    expect(postFromReel('YOUTUBE', reel)).toMatchObject({ text: 'For X', post_type: 'FEED', reel_project_id: 'r1' });
    expect(postFromReel('X', { ...reel, variants: [] }).text).toBe('Sunday run');
  });

  it('takes a pod’s caption and the way to it, and as many banners and hosts as the network takes', () => {
    const slides = Array.from({ length: 12 }, (_, index) => ({ url: `https://ik.imagekit.io/duncit/slide-${index}.png` }));
    const pod = { pod_id: 'd1', pod_url: 'https://duncit.com/pods/run', slides, collaborators: ['a.b', 'c.d', 'e.f', 'g.h'], caption: 'Run with us', hashtags: ['run'] };
    const onInstagram = postFromPod('INSTAGRAM', pod);
    expect(onInstagram).toMatchObject({ text: 'Run with us\n\nhttps://duncit.com/pods/run\n\n#run', collaborators: ['a.b', 'c.d', 'e.f'], pod_id: 'd1' });
    expect(onInstagram.media).toHaveLength(10);
    expect(onInstagram.media[0]).toEqual({ url: 'https://ik.imagekit.io/duncit/slide-0.png', type: 'IMAGE' });
    expect(postFromPod('X', pod)).toMatchObject({ collaborators: [] });
    expect(postFromPod('X', pod).media).toHaveLength(4);
    expect(postFromPod('YOUTUBE', pod).media).toEqual([]);
  });
});

describe('what the last button does', () => {
  const own = newPost({ scheduled_at: '2026-12-05T04:30:00.000Z' });
  const following = newPost();

  it('keeps a draft, hands it to a reviewer, sends it or puts it in the queue', () => {
    expect(outcomeOf({ when: 'DRAFT', at: '', posts: [own] }, true)).toBe('DRAFT');
    expect(outcomeOf({ when: 'NOW', at: '', posts: [following] }, true)).toBe('APPROVAL');
    expect(outcomeOf({ when: 'NOW', at: '', posts: [own, following] }, false)).toBe('NOW');
    expect(outcomeOf({ when: 'LATER', at: 'x', posts: [following] }, false)).toBe('BOOKED');
    // For now, but every post has a time of its own: nothing goes now.
    expect(outcomeOf({ when: 'NOW', at: '', posts: [own] }, false)).toBe('BOOKED');
  });

  it('knows when the first post goes', () => {
    expect(firstTime({ when: 'LATER', at: '2026-12-12T04:30:00.000Z', posts: [following, own] }).toISOString()).toBe('2026-12-05T04:30:00.000Z');
    expect(firstTime({ when: 'LATER', at: '2026-12-01T04:30:00.000Z', posts: [following, own] }).toISOString()).toBe('2026-12-01T04:30:00.000Z');
  });

  it('is named, asked about and answered in the words of what it does', () => {
    const outcomes: Outcome[] = ['DRAFT', 'APPROVAL', 'NOW', 'BOOKED'];
    expect(outcomes.map((outcome) => outcomeLabel(t, outcome))).toEqual(['Save as draft', 'Send for approval', 'Send now', 'Schedule']);
    expect(outcomes.map((outcome) => doneText(t, outcome, '5 Dec 2026 10:00'))).toEqual(['Draft saved.', 'Sent for approval', 'The campaign is going out.', 'Scheduled for 5 Dec 2026 10:00.']);
    const said = { name: 'Weekend reels', accounts: 'Duncit India', posts: 2, time: '5 Dec 2026 10:00' };
    expect(questionOf(t, 'NOW', { ...said, posts: 1 })).toEqual({ title: 'Publish 1 post now?', message: '“Weekend reels” goes out now on Duncit India. A post with a time of its own waits for it.' });
    expect(questionOf(t, 'BOOKED', said)).toEqual({ title: 'Schedule 2 posts?', message: '“Weekend reels” goes out on Duncit India. The first post goes out on 5 Dec 2026 10:00.' });
    expect(questionOf(t, 'APPROVAL', said)).toEqual({ title: 'Send 2 posts for approval?', message: 'Nothing of “Weekend reels” goes out before a manager says yes.' });
  });

  it('is a manager’s to do alone, and an editor’s to ask for', () => {
    expect(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'].map((role) => mayPublishPosts([role]))).toEqual([true, true, true]);
    expect([mayPublishPosts(['MARKETING_EDITOR']), mayPublishPosts([]), mayPublishPosts(undefined)]).toEqual([false, false, false]);
  });
});

describe('what has to be put right', () => {
  it('is done where the accounts, the keys or the network’s console are', () => {
    expect(placesOf('RECONNECT')).toEqual(['ACCOUNTS']);
    expect(placesOf('MISSING_PERMISSION')).toEqual(['GUIDE', 'ACCOUNTS']);
    expect(placesOf('NOT_CONFIGURED')).toEqual(['KEYS', 'GUIDE']);
    expect(placesOf('NOT_YET')).toEqual([]);
    const fix = (gap: SocialMetricGap) => ({ gap, why: 'Why', accounts: [] });
    expect([...allPlaces([fix('RECONNECT'), fix('API_VERSION')])]).toEqual(['ACCOUNTS', 'KEYS']);
  });

  it('is told once, with every account it is about, and only what somebody can do something about', () => {
    const known = { gap: 'RECONNECT' as const, why: 'Reconnect it.', accounts: ['Duncit Goa'] };
    const posts = [
      makePostInsights({ figures: [noFigure('SAVES', 'MISSING_PERMISSION', NO_SAVES), noFigure('VIEWS', 'RECONNECT', 'Reconnect it.'), noFigure('REACH', 'NOT_YET', 'Not yet.'), figure('LIKES', 3)] }),
      makePostInsights({ account_name: '', figures: [noFigure('SHARES', 'ACCESS_LEVEL', 'The plan is too small.')] }),
    ];
    const accounts = [makeInsightsAccount({ name: 'Duncit Goa', figures: [noFigure('PROFILE_VISITS', 'MISSING_PERMISSION', NO_SAVES)] })];
    expect(fixesOf([known], { posts, accounts })).toEqual([
      { gap: 'RECONNECT', why: 'Reconnect it.', accounts: ['Duncit Goa', 'Duncit India'] },
      { gap: 'MISSING_PERMISSION', why: NO_SAVES, accounts: ['Duncit India', 'Duncit Goa'] },
      { gap: 'ACCESS_LEVEL', why: 'The plan is too small.', accounts: [] },
    ]);
    expect(fixesOf([], { posts: [], accounts: [] })).toEqual([]);
  });
});

describe('the figures a network gives', () => {
  const METRICS: SocialMetric[] = ['VIEWS', 'REACH', 'ENGAGEMENT', 'LIKES', 'COMMENTS', 'SHARES', 'SAVES', 'LINK_CLICKS', 'POST_CLICKS', 'PROFILE_VISITS', 'FOLLOWS', 'VIDEO_VIEWS', 'WATCH_TIME_S', 'AVG_WATCH_S'];
  const numbers = renderHook(() => useCampaignNumbers()).result.current;
  const format: FigureFormat = renderHook(() => useFigureFormat()).result.current;

  it('each have a name and a line saying what they count', () => {
    const labels = METRICS.map((metric) => metricLabel(t, metric));
    expect(new Set(labels).size).toBe(METRICS.length);
    expect(labels).toEqual(expect.arrayContaining(['Views', 'Reach', 'Saves', 'Link clicks', 'Average watch time']));
    for (const metric of METRICS) expect(metricHint(t, metric)).not.toContain('marketing.');
  });

  it('are read as counts, or as how long', () => {
    expect(format('VIEWS', 1234567)).toBe('12,34,567');
    expect(format('WATCH_TIME_S', 3720)).toBe('1h 2m');
    expect(format('AVG_WATCH_S', 6)).toBe('6s');
  });

  it('are tiles, and never one for a figure that is not there', () => {
    const tiles = figureTiles({ t, numbers, format, insights: makeInsights() });
    expect(tiles.map(({ key, value }) => [key, value])).toEqual([
      ['views', '20,100'],
      ['reach', '12,400'],
      ['watch_time_s', '2h 2m'],
      ['engagement_rate', '4.2%'],
    ]);
    expect(tiles[0].hint).toBe('How often its posts were seen');
  });

  it('say so when they are of some of the posts only, and leave out a rate nobody can work out', () => {
    const insights = makeInsights({ engagement_rate: null, posts: [makePostInsights(), makePostInsights({ post_id: 'p2' })], figures: [figure('VIEWS', 10, 1), figure('REACH', 5, 2)] });
    expect(figureTiles({ t, numbers, format, insights }).map(({ hint }) => hint)).toEqual(['From 1 of 2 posts', 'People who saw a post, once for each post they saw']);
  });

  it('that are not there say why, each reason once', () => {
    expect(gapsOf(makeInsights().figures)).toEqual([
      { why: NO_SAVES, metrics: ['SAVES', 'FOLLOWS'] },
      { why: 'Instagram does not count this here.', metrics: ['POST_CLICKS'] },
    ]);
  });

  it('of a row are found by name, as they are shown and as they are sorted', () => {
    const row = withFigures(makeInsightsAccount());
    expect(row.values).toEqual({ REACH: 15000, PROFILE_VISITS: null });
    expect(row.cells.PROFILE_VISITS?.gap).toBe('NOT_YET');
    expect(row.name).toBe('Duncit India');
  });
});

describe('asking the network again', () => {
  const READ = '2026-11-22T04:30:00.000Z';
  const limited = noFigure('VIEWS', 'RATE_LIMITED', 'Instagram is limiting how often it may be asked.');

  it('can be done a minute after the last time', () => {
    expect(freeAt(makeInsights({ read_at: READ }))).toBe(Date.parse('2026-11-22T04:31:00.000Z'));
    expect(freeAt(makeInsights({ read_at: null }))).toBe(0);
  });

  it('waits for its next turn once the network has said it was asked too often', () => {
    const next_read_at = '2026-11-22T10:30:00.000Z';
    expect(limitedWhy(makeInsights({ figures: [limited] }))).toBe('Instagram is limiting how often it may be asked.');
    expect(limitedWhy(makeInsights())).toBe('');
    expect(freeAt(makeInsights({ read_at: READ, next_read_at, figures: [limited] }))).toBe(Date.parse(next_read_at));
    expect(freeAt(makeInsights({ read_at: READ, next_read_at: null, figures: [limited] }))).toBe(Date.parse('2026-11-22T04:31:00.000Z'));
  });

  it('is held back until the moment has come, and not longer', () => {
    vi.useFakeTimers({ now: new Date(READ) });
    const { result, rerender } = renderHook(({ moment }) => useIsAhead(moment), { initialProps: { moment: Date.parse(READ) + 60_000 } });
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(59_000));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(1_000));
    expect(result.current).toBe(false);
    // Something that was over before it was asked about.
    act(() => vi.advanceTimersByTime(600_000));
    rerender({ moment: Date.parse(READ) + 300_000 });
    act(() => vi.advanceTimersByTime(0));
    expect(result.current).toBe(false);
  });
});

describe('every network', () => {
  it.each<SocialChannel>([...SOCIAL_CHANNELS])('%s can be posted to with words, or with what it shows', (channel) => {
    const media = channel === 'YOUTUBE' ? [{ url: 'https://ik.imagekit.io/duncit/run.mp4', type: 'VIDEO' as const }] : [IMAGE];
    expect(postProblems(t, channel, newPost({ text: 'Join us', media }))).toEqual([]);
  });
});
