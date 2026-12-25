/**
 * A video in two languages is ONE video to learn: its English and Hindi
 * recordings share a pair key and are grouped, their numbers added together.
 */
import { groupVideos, playlistRenames, videosInPlaylist, type CatalogRow } from '../../learningCatalog';

const row = (id: string, over: Partial<CatalogRow> = {}): CatalogRow => ({
  id,
  key: id,
  portal: 'crm',
  playlist: 'A: Portal and MCP track',
  title: id,
  language: 'en',
  thumbnail_url: '',
  duration_sec: 100,
  size_bytes: 10,
  sort_order: 0,
  view_count: 0,
  like_count: 0,
  comment_count: 0,
  ...over,
});

describe('groupVideos', () => {
  it('makes one video of the two recordings that share a key, in the order the first appears', () => {
    const videos = groupVideos([
      row('en-1', { key: 'CRM-001', view_count: 10, like_count: 3, comment_count: 1 }),
      row('solo'),
      row('hi-1', { key: 'CRM-001', language: 'hi', view_count: 5, like_count: 2, comment_count: 4 }),
    ]);
    expect(videos.map((video) => video.key)).toEqual(['CRM-001', 'solo']);
    expect(videos[0].rows.map((item) => item.id)).toEqual(['en-1', 'hi-1']);
    expect(videos[0].counts).toEqual({ view_count: 15, like_count: 5, comment_count: 5 });
    expect(videos[1].counts).toEqual({ view_count: 0, like_count: 0, comment_count: 0 });
  });

  it('shows the recording in the preferred language, English unless told otherwise', () => {
    const rows = [row('hi-1', { key: 'CRM-001', language: 'hi' }), row('en-1', { key: 'CRM-001' })];
    expect(groupVideos(rows)[0].lead.id).toBe('en-1');
    expect(groupVideos(rows, 'hi')[0].lead.id).toBe('hi-1');
  });

  it('falls back to the first recording when the preferred language is missing', () => {
    expect(groupVideos([row('hi-only', { language: 'hi' })])[0].lead.id).toBe('hi-only');
  });

  it('files the video where its lead recording is, with the playlist as it is written in a URL', () => {
    const [video] = groupVideos([row('a', { portal: 'finance', playlist: 'Refunds & Payouts' })]);
    expect(video).toMatchObject({ portal: 'finance', playlist: 'Refunds & Payouts', slug: 'refunds-payouts' });
  });

  it('is empty for no recordings', () => {
    expect(groupVideos([])).toEqual([]);
  });
});

describe('playlist names across languages', () => {
  const paired = (n: number, en: string, hi: string) => [
    row(`en-${n}`, { key: `K${n}`, playlist: en }),
    row(`hi-${n}`, { key: `K${n}`, playlist: hi, language: 'hi' }),
  ];

  it('lists a video that lacks the language under the name its paired neighbours use, the commonest one', () => {
    const rows = [...paired(1, 'Surveys', 'सर्वे'), ...paired(2, 'Forms', 'सर्वे'), ...paired(3, 'Surveys', 'सर्वे'), row('solo', { playlist: 'सर्वे', language: 'hi' })];
    expect(playlistRenames(rows)).toEqual([{ portal: 'crm', from: 'सर्वे', to: 'Surveys' }]);
    expect(groupVideos(rows).find((video) => video.key === 'solo')).toMatchObject({ playlist: 'Surveys', slug: 'surveys' });
  });

  it('never renames a name the language uses, an unfiled video, or across portals', () => {
    expect(playlistRenames([...paired(1, 'Surveys', 'Surveys'), ...paired(2, '', 'सर्वे'), ...paired(3, 'Forms', '')])).toEqual([]);
    expect(playlistRenames([row('en', { key: 'K' }), row('hi', { key: 'K', portal: 'finance', playlist: 'x', language: 'hi' })])).toEqual([]);
  });

  it('finds a playlist by the name it is listed under, else by any recording’s own name', () => {
    const videos = groupVideos([...paired(1, 'Surveys', 'सर्वे'), row('solo', { playlist: 'Other' })]);
    expect(videosInPlaylist(videos, 'surveys').map((video) => video.key)).toEqual(['K1']);
    expect(videosInPlaylist(videos, 'सर्वे').map((video) => video.key)).toEqual(['K1']);
    expect(videosInPlaylist(videos, 'missing')).toEqual([]);
  });
});
