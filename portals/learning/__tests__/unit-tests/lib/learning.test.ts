import { describe, expect, it } from 'vitest';
import { fallbackT } from '@duncit/shell';
import { ALL_PLAYLISTS, inPlaylist, playlistsOf, playlistSlug, portalName, portalPath } from '../../../src/lib/learning';
import type { StaffLearning } from '../../../src/lib/queries';

const row = (id: string, playlist: string | null): StaffLearning => ({
  id,
  title: `Video ${id}`,
  description: '',
  language: 'en',
  video_url: `https://cdn.test/${id}.mp4`,
  thumbnail_url: `https://cdn.test/${id}.jpg`,
  duration_sec: 60,
  watched_by_me: false,
  audio_versions: [],
  playlist,
});

describe('portalName', () => {
  it("uses the server's label when it sends one", () => {
    expect(portalName(fallbackT, { portal: 'crm', label: 'CRM & Calling' })).toBe('CRM & Calling');
  });

  it('falls back to the shipped name for the portal key', () => {
    expect(portalName(fallbackT, { portal: 'finance', label: null })).toBe('Finance');
    expect(portalName(fallbackT, { portal: 'partners' })).toBe('Partners');
  });

  it('shows the key itself for a portal added after this build', () => {
    expect(portalName(fallbackT, { portal: 'legal', label: '' })).toBe('legal');
  });
});

describe('portalPath', () => {
  it("is the portal's training page, with the key escaped", () => {
    expect(portalPath('crm')).toBe('/learn/crm');
    expect(portalPath('a/b')).toBe('/learn/a%2Fb');
  });
});

describe('playlists', () => {
  const rows = [row('1', 'Calling basics'), row('2', null), row('3', ' Follow-ups '), row('4', 'calling  Basics'), row('5', '  ')];

  it('slugs a label for the URL and the tab ids: no spaces, never "all"', () => {
    expect(playlistSlug('Calling  Basics')).toBe('p-calling-basics');
    expect(playlistSlug('All')).not.toBe(ALL_PLAYLISTS);
  });

  it('lists each playlist once, in the order it first appears, leaving blank ones out', () => {
    expect(playlistsOf(rows)).toEqual([
      { value: 'p-calling-basics', label: 'Calling basics' },
      { value: 'p-follow-ups', label: 'Follow-ups' },
    ]);
  });

  it('keeps every video under "All videos" and only that playlist\'s under a playlist', () => {
    expect(inPlaylist(rows, ALL_PLAYLISTS).map((learning) => learning.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(inPlaylist(rows, 'p-calling-basics').map((learning) => learning.id)).toEqual(['1', '4']);
    expect(inPlaylist(rows, 'p-follow-ups').map((learning) => learning.id)).toEqual(['3']);
    expect(inPlaylist(rows, 'p-gone')).toEqual([]);
  });
});
