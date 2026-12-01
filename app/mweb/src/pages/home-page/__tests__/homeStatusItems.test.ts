import { describe, expect, it } from 'vitest';
import { buildHomeStatusEntries, buildMyStatusViewer, buildOfficialEntry, initials } from '../homeStatusItems';

const baseArgs = {
  followedClubs: [] as any[],
  followedUsers: [] as any[],
  followedPosts: [] as any[],
};

/** Deterministic (identity) shuffle so ordering assertions stay stable. */
const identity = <T,>(items: T[]) => items;

describe('initials', () => {
  it('takes up to two leading letters, uppercased', () => {
    expect(initials('Asha Verma')).toBe('AV');
    expect(initials('madonna')).toBe('M');
    expect(initials(null)).toBe('');
  });
});

describe('buildHomeStatusEntries (bug 2/3 order)', () => {
  it('orders club rings before people', () => {
    const entries = buildHomeStatusEntries({
      ...baseArgs,
      followedClubs: [
        {
          id: 'c1',
          club_id: 'club1',
          club_name: 'Runners',
          club_moments: [{ url: 'm.jpg', type: 'IMAGE' }],
          club_feature_images_and_videos: [],
        },
      ],
      // The ring comes from a LIVE club story, never from club_moments.
      clubStories: [
        {
          id: 'cs1',
          club_id: 'c1',
          image_url: 'cs.jpg',
          media_type: 'IMAGE',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        },
      ],
      followedUsers: [{ user_id: 'u1', full_name: 'Asha Verma', first_name: 'Asha', profile_photo: 'u.jpg' }],
      followedPosts: [
        { id: 'sp1', author_id: 'u1', image_url: 'st.jpg', media_type: 'IMAGE', caption: 'Hi', created_at: 'now', expires_at: 'later' },
      ],
    }, identity);
    expect(entries.map((e) => e.key)).toEqual(['club-c1', 'user-u1']);
    expect(entries[0].viewer.slides?.[0]?.mediaUrl).toBe('cs.jpg');
    expect(entries[1].viewer.slides?.[0]?.mediaUrl).toBe('st.jpg');
    // The user's story carries a post id so it can be liked/recorded/viewed.
    expect(entries[1].viewer.kind).toBe('user');
    expect(entries[1].viewer.slides?.[0]?.id).toBeDefined();
  });

  it('gives a followed person no tile without a live story — same rule as the native rail', () => {
    const entries = buildHomeStatusEntries({
      ...baseArgs,
      followedUsers: [
        { user_id: 'quiet', full_name: 'Quiet One', first_name: 'Quiet', profile_photo: 'q.jpg' },
        { user_id: 'expired', full_name: 'Old Story', first_name: 'Old' },
        { user_id: 'live', full_name: 'Live One', first_name: 'Live' },
      ],
      followedPosts: [
        { id: 'old', author_id: 'expired', image_url: 'o.jpg', expires_at: new Date(Date.now() - 1_000).toISOString() },
        { id: 'new', author_id: 'live', image_url: 'n.jpg', expires_at: new Date(Date.now() + 3_600_000).toISOString() },
      ],
    }, identity);
    expect(entries.map((e) => e.key)).toEqual(['user-live']);
  });

  it('drops a club whose only media is permanent club_moments — those never expire', () => {
    const entries = buildHomeStatusEntries({
      ...baseArgs,
      followedClubs: [
        {
          id: 'c1',
          club_id: 'club1',
          club_name: 'Runners',
          // Permanent "past event photos" — must NOT become a story ring.
          club_moments: [{ url: 'm.jpg', type: 'IMAGE' }],
          club_feature_images_and_videos: [{ url: 'f.jpg', type: 'IMAGE' }],
        },
      ],
      clubStories: [],
    });
    expect(entries).toEqual([]);
  });

  it('drops a club story that has passed its 24h window', () => {
    const entries = buildHomeStatusEntries({
      ...baseArgs,
      followedClubs: [{ id: 'c1', club_id: 'club1', club_name: 'Runners', club_feature_images_and_videos: [] }],
      clubStories: [
        {
          id: 'cs-old',
          club_id: 'c1',
          image_url: 'old.jpg',
          media_type: 'IMAGE',
          expires_at: new Date(Date.now() - 1_000).toISOString(),
        },
      ],
    });
    expect(entries).toEqual([]);
  });

  it('greys a club ring once every club story has been seen', () => {
    const ring = (seen: boolean) =>
      buildHomeStatusEntries({
        ...baseArgs,
        followedClubs: [{ id: 'c1', club_id: 'club1', club_name: 'Runners', club_feature_images_and_videos: [] }],
        clubStories: [
          {
            id: 'cs1',
            club_id: 'c1',
            image_url: 'cs.jpg',
            media_type: 'VIDEO',
            seen_by_me: seen,
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          },
        ],
      })[0];
    expect(ring(false).active).toBe(true);
    expect(ring(true).active).toBe(false);
    // A video story fills videoUrl, not imageUrl.
    expect(ring(false).videoUrl).toBe('cs.jpg');
    expect(ring(false).imageUrl).toBeNull();
  });

  it('marks a user ring unseen until every story is seen (Bug 2)', () => {
    const withSeen = (seen: boolean) =>
      buildHomeStatusEntries({
        ...baseArgs,
        followedUsers: [{ user_id: 'u1', full_name: 'Asha', first_name: 'Asha' }],
        followedPosts: [
          { id: 'p1', author_id: 'u1', image_url: 'a.jpg', media_type: 'IMAGE', seen_by_me: seen },
        ],
      })[0];
    expect(withSeen(false).active).toBe(true);
    expect(withSeen(true).active).toBe(false);
  });

  it('places unseen tiles first and pushes seen tiles to the end', () => {
    const entries = buildHomeStatusEntries(
      {
        ...baseArgs,
        followedUsers: [
          { user_id: 'seen', full_name: 'Seen One', first_name: 'Seen' },
          { user_id: 'unseen', full_name: 'Unseen One', first_name: 'Unseen' },
        ],
        followedPosts: [
          { id: 'ps', author_id: 'seen', image_url: 'a.jpg', media_type: 'IMAGE', seen_by_me: true },
          { id: 'pu', author_id: 'unseen', image_url: 'b.jpg', media_type: 'IMAGE', seen_by_me: false },
        ],
      },
      identity,
    );
    expect(entries.map((e) => e.key)).toEqual(['user-unseen', 'user-seen']);
  });
});

describe('buildMyStatusViewer', () => {
  it('returns null without stories and a payload with them', () => {
    expect(buildMyStatusViewer({ full_name: 'Me', my_stories: [] })).toBeNull();
    const viewer = buildMyStatusViewer({
      full_name: 'Me',
      profile_photo: 'me.jpg',
      my_stories: [{ image_url: 'a.jpg', media_type: 'IMAGE', caption: '', created_at: 'now', expires_at: 'later' }],
    });
    expect(viewer?.label).toBe('Me');
    expect(viewer?.slides).toHaveLength(1);
  });

  // The 24h rule holds even when the feed was fetched before the boundary — an
  // expired story never becomes a slide, and a rail of only-expired stories is
  // no rail at all.
  it('drops stories past their 24h expiry', () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 60_000).toISOString();
    const viewer = buildMyStatusViewer({
      full_name: 'Me',
      my_stories: [
        { id: 's-old', image_url: 'old.jpg', media_type: 'IMAGE', expires_at: past },
        { id: 's-live', image_url: 'live.jpg', media_type: 'IMAGE', expires_at: future },
      ],
    });
    expect((viewer?.slides ?? []).map((s) => s.id)).toEqual(['s-live']);
    expect(
      buildMyStatusViewer({
        full_name: 'Me',
        my_stories: [{ id: 's-old', image_url: 'old.jpg', media_type: 'IMAGE', expires_at: past }],
      }),
    ).toBeNull();
  });
});

describe('buildOfficialEntry', () => {
  const slide = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: 's1',
    mediaUrl: 'https://x/a.jpg',
    mediaType: 'IMAGE' as const,
    caption: 'Hi',
    linkUrl: '',
    linkInternal: false,
    seen: false,
    expiresAt: null,
    ...overrides,
  });

  it('returns null when there are no live slides', () => {
    expect(buildOfficialEntry([], 'Duncit', 'Duncit')).toBeNull();
  });

  it('fills the header circle from the first slide when it is an image', () => {
    const entry = buildOfficialEntry([slide()] as any, 'Duncit', 'Duncit');
    expect(entry?.imageUrl).toBe('https://x/a.jpg');
    expect(entry?.videoUrl).toBeNull();
    expect(entry?.viewer.avatarUrl).toBe('https://x/a.jpg');
  });

  it('puts the first slide in videoUrl and leaves the avatar unset when every slide is a video', () => {
    const entry = buildOfficialEntry(
      [slide({ id: 'v1', mediaType: 'VIDEO', mediaUrl: 'https://x/a.mp4' })] as any,
      'Duncit',
      'Duncit',
    );
    expect(entry?.imageUrl).toBeNull();
    expect(entry?.videoUrl).toBe('https://x/a.mp4');
    expect(entry?.viewer.avatarUrl).toBeUndefined();
  });

  it('finds the first IMAGE slide for the avatar even when the group opens on a video', () => {
    const entry = buildOfficialEntry(
      [
        slide({ id: 'v1', mediaType: 'VIDEO', mediaUrl: 'https://x/a.mp4' }),
        slide({ id: 'i1', mediaType: 'IMAGE', mediaUrl: 'https://x/b.jpg' }),
      ] as any,
      'Duncit',
      'Duncit',
    );
    expect(entry?.viewer.avatarUrl).toBe('https://x/b.jpg');
  });

  it('is active while any slide is unseen, and quiet once every slide is seen', () => {
    expect(buildOfficialEntry([slide({ seen: false })] as any, 'Duncit', 'Duncit')?.active).toBe(true);
    expect(buildOfficialEntry([slide({ seen: true })] as any, 'Duncit', 'Duncit')?.active).toBe(false);
  });

  it("carries the label, initials and each slide's link fields straight through", () => {
    const entry = buildOfficialEntry(
      [slide({ linkUrl: '/promo', linkInternal: true, caption: 'Sale', expiresAt: '2026-01-01' })] as any,
      'Duncit App',
      'Status tile',
    );
    expect(entry?.key).toBe('official');
    expect(entry?.label).toBe('Status tile');
    expect(entry?.initials).toBe('DA');
    expect(entry?.viewer.label).toBe('Duncit App');
    expect(entry?.viewer.kind).toBe('official');
    expect(entry?.viewer.slides?.[0]).toMatchObject({
      id: 's1',
      mediaUrl: 'https://x/a.jpg',
      mediaType: 'IMAGE',
      caption: 'Sale',
      expiresAt: '2026-01-01',
      linkUrl: '/promo',
      linkInternal: true,
    });
  });

  it('says which campaign shows a slide, and nothing for one made on its own', () => {
    const entry = buildOfficialEntry([slide({ campaignId: 'c1' }), slide({ id: 's2' })] as any, 'Duncit', 'Duncit');
    expect(entry?.viewer.slides?.map((shown) => shown.campaignId)).toEqual(['c1', undefined]);
  });
});
