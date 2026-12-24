/**
 * A video in two languages is ONE video to learn: its English and Hindi
 * recordings share a pair key and are grouped, their numbers added together.
 */
import { groupVideos, type CatalogRow } from '../../learningCatalog';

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
