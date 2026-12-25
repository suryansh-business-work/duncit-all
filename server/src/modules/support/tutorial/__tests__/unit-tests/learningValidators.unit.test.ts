/**
 * What the Learning player and the upload screen may send. Out-of-range
 * figures are refused, not trimmed: a client that sends them is broken.
 */
import type { GraphQLError } from 'graphql';
import { obj, shape } from '@utils/zod-fields';
import { validate } from '@utils/validate';
import { learningHeartbeatSchema } from '../../learningBeat.validator';
import { pairKey, renditions, videoBytes } from '../../learningVideo.validator';
import { legacyPlaylistSlug, listSlug, namesPlaylist, playlistSlug, videoKey } from '../../learning.constants';

const videoSchema = obj(shape({ pair_key: pairKey, renditions, size_bytes: videoBytes }));

/** The messages a call was refused with, or none when it was accepted. */
async function errorsOf(schema: Parameters<typeof validate>[0], input: unknown): Promise<string[]> {
  try {
    await validate(schema, input);
  } catch (error) {
    return (error as GraphQLError).extensions.errors as string[];
  }
  return [];
}

const TUTORIAL = '507f1f77bcf86cd799439011';
const beat = (over: Record<string, unknown> = {}) => ({
  tutorial_id: TUTORIAL,
  session_id: 'session-abc123',
  seq: 0,
  position_sec: 12.5,
  played_sec: 5,
  wall_sec: 5,
  speed: 1,
  ...over,
});

describe('learningHeartbeatSchema', () => {
  it('accepts a normal beat and trims the ids', async () => {
    const parsed = await validate(learningHeartbeatSchema, beat({ tutorial_id: ` ${TUTORIAL} `, session_id: ' session-abc123 ', muted: false, tab_hidden: true, language: 'hi', ended: false }));
    expect(parsed).toMatchObject({ tutorial_id: TUTORIAL, session_id: 'session-abc123', seq: 0, speed: 1, language: 'hi', tab_hidden: true });
  });

  it.each([
    [{ played_sec: 31 }, 'played_sec must be between 0 and 30'],
    [{ played_sec: -1 }, 'played_sec must be between 0 and 30'],
    [{ wall_sec: 31 }, 'wall_sec must be between 0 and 30'],
    [{ wall_sec: -0.5 }, 'wall_sec must be between 0 and 30'],
    [{ position_sec: 90_000 }, 'position_sec must be between 0 and a day'],
    [{ position_sec: -1 }, 'position_sec must be between 0 and a day'],
    [{ speed: 0.2 }, 'speed must be between 0.25 and 4'],
    [{ speed: 4.5 }, 'speed must be between 0.25 and 4'],
    [{ seq: 1.5 }, 'seq must be a whole number'],
    [{ seq: -1 }, 'seq cannot be negative'],
    [{ seq: 10_000_001 }, 'seq is too large'],
    [{ session_id: 'short' }, 'The session id is too short'],
    [{ session_id: 'a'.repeat(65) }, 'The session id is too long'],
    [{ session_id: 'has a space in it' }, 'The session id may hold letters, digits, dashes and underscores'],
    [{ tutorial_id: '  ' }, 'Say which video this is'],
    [{ language: 'fr' }, 'language must be one of the following values: en, hi'],
  ])('refuses %j', async (over, message) => {
    expect(await errorsOf(learningHeartbeatSchema, beat(over))).toContain(message);
  });

  it('accepts the edges of every range', async () => {
    expect(await errorsOf(learningHeartbeatSchema, beat({ played_sec: 30, wall_sec: 30, speed: 0.25, position_sec: 0, seq: 0 }))).toEqual([]);
    expect(await errorsOf(learningHeartbeatSchema, beat({ played_sec: 0, wall_sec: 0, speed: 4, position_sec: 86_400, seq: 10_000_000 }))).toEqual([]);
  });

  it('refuses a beat that leaves a required figure out', async () => {
    const { played_sec: _played, ...without } = beat();
    expect(await errorsOf(learningHeartbeatSchema, without)).toContain('played_sec must be between 0 and 30');
  });

  it('wants both ends of a seek or neither', async () => {
    const message = 'A seek needs both where it left and where it landed';
    expect(await errorsOf(learningHeartbeatSchema, beat({ seek_from_sec: 10 }))).toContain(message);
    expect(await errorsOf(learningHeartbeatSchema, beat({ seek_to_sec: 10 }))).toContain(message);
    expect(await errorsOf(learningHeartbeatSchema, beat({ seek_from_sec: 10, seek_to_sec: 90 }))).toEqual([]);
    expect(await errorsOf(learningHeartbeatSchema, beat({ seek_from_sec: null, seek_to_sec: null }))).toEqual([]);
    expect(await errorsOf(learningHeartbeatSchema, beat({ seek_from_sec: -1, seek_to_sec: 4 }))).toContain('seek_from_sec must be between 0 and a day');
  });
});

describe('the video additions', () => {
  it('accepts a video without any of them, so older Support builds keep saving', async () => {
    expect(await errorsOf(videoSchema, {})).toEqual([]);
  });

  it('stores the pair key trimmed and upper-case, so CRM-001 and crm-001 are one video', async () => {
    expect(await validate(videoSchema, { pair_key: '  crm-001 ' })).toMatchObject({ pair_key: 'CRM-001' });
    expect(await validate(videoSchema, { pair_key: '' })).toMatchObject({ pair_key: '' });
  });

  it('refuses a pair key with spaces or marks, or a long one', async () => {
    expect(await errorsOf(videoSchema, { pair_key: 'crm 001' })).toContain('Use letters, digits, dots, dashes and underscores, like CRM-001');
    expect(await errorsOf(videoSchema, { pair_key: '-CRM' })).toContain('Use letters, digits, dots, dashes and underscores, like CRM-001');
    expect(await errorsOf(videoSchema, { pair_key: 'A'.repeat(81) })).toContain('Keep the pair key under 80 characters');
    expect(await errorsOf(videoSchema, { pair_key: 'A'.repeat(80) })).toEqual([]);
  });

  it('keeps the size to whole bytes between 0 and a terabyte', async () => {
    expect(await errorsOf(videoSchema, { size_bytes: 0 })).toEqual([]);
    expect(await errorsOf(videoSchema, { size_bytes: 1_000_000_000_000 })).toEqual([]);
    expect(await errorsOf(videoSchema, { size_bytes: 1.5 })).toContain('The size is a whole number of bytes');
    expect(await errorsOf(videoSchema, { size_bytes: -1 })).not.toEqual([]);
    expect(await errorsOf(videoSchema, { size_bytes: 1_000_000_000_001 })).not.toEqual([]);
  });

  describe('renditions', () => {
    const copy = (over: Record<string, unknown> = {}) => ({ label: '720p', height: 720, url: 'https://cdn.example.com/a-720.mp4', ...over });

    it('accepts up to six qualities, each with its own name and height, size defaulting to 0', async () => {
      const parsed = await validate(videoSchema, { renditions: [copy(), copy({ label: '480p', height: 480, size_bytes: 1200 })] });
      expect(parsed.renditions).toEqual([
        { label: '720p', height: 720, url: 'https://cdn.example.com/a-720.mp4', size_bytes: 0 },
        { label: '480p', height: 480, url: 'https://cdn.example.com/a-720.mp4', size_bytes: 1200 },
      ]);
      expect(await errorsOf(videoSchema, { renditions: [] })).toEqual([]);
    });

    it('refuses a seventh quality', async () => {
      const seven = [144, 240, 360, 480, 720, 1080, 1440].map((height) => copy({ label: `${height}p`, height }));
      expect(await errorsOf(videoSchema, { renditions: seven })).toContain('Add at most 6 qualities');
    });

    it('refuses a link that is not https', async () => {
      expect(await errorsOf(videoSchema, { renditions: [copy({ url: 'http://cdn.example.com/a.mp4' })] })).toContain('The link must be an https link');
      expect(await errorsOf(videoSchema, { renditions: [copy({ url: 'not a link' })] })).toContain('The link must be an https link');
    });

    it('refuses two qualities with the same height or the same name', async () => {
      expect(await errorsOf(videoSchema, { renditions: [copy(), copy({ label: '720 HD' })] })).toContain('Each quality needs its own picture height');
      expect(await errorsOf(videoSchema, { renditions: [copy(), copy({ label: '720P', height: 480 })] })).toContain('Each quality needs its own name');
    });

    it('refuses a height outside 144 to 4320, a long name and a missing name', async () => {
      expect(await errorsOf(videoSchema, { renditions: [copy({ height: 100 })] })).toContain('The picture height is at least 144 pixels');
      expect(await errorsOf(videoSchema, { renditions: [copy({ height: 5000 })] })).toContain('The picture height is at most 4320 pixels');
      expect(await errorsOf(videoSchema, { renditions: [copy({ height: 720.5 })] })).toContain('The picture height is a whole number of pixels');
      expect(await errorsOf(videoSchema, { renditions: [copy({ label: 'x'.repeat(13) })] })).toContain('Keep the quality name under 12 characters');
      expect(await errorsOf(videoSchema, { renditions: [copy({ label: '  ' })] })).toContain('Name the quality, like 720p');
    });
  });
});

describe('playlistSlug and videoKey', () => {
  it('writes a playlist the way it appears in a URL', () => {
    expect(playlistSlug('A: Portal and MCP track')).toBe('a-portal-and-mcp-track');
    expect(playlistSlug('  Basics  ')).toBe('basics');
    expect(playlistSlug('')).toBe('');
    expect(playlistSlug('x'.repeat(100))).toHaveLength(80);
  });

  it('drops accents and marks and keeps letters and digits', () => {
    expect(playlistSlug('Café Basics 101')).toBe('cafe-basics-101');
  });

  it('keeps the matras of a Hindi name, and still opens a link written the old way', () => {
    const hindi = 'H: एक्सटर्नल सर्वे';
    expect(playlistSlug(hindi)).toBe('h-एक्सटर्नल-सर्वे');
    expect(legacyPlaylistSlug(hindi)).toBe('h-एक-सटर-नल-सर-व');
    expect(namesPlaylist(hindi, 'H-एक्सटर्नल-सर्वे')).toBe(true);
    expect(namesPlaylist(hindi, legacyPlaylistSlug(hindi))).toBe(true);
    expect(namesPlaylist(hindi, 'unfiled')).toBe(false);
    expect(namesPlaylist('', 'unfiled')).toBe(true);
    expect(namesPlaylist('', '')).toBe(false);
    expect(listSlug('!!!')).toBe('unfiled');
  });

  it('makes the pair key the video, or the recording itself when it has none', () => {
    expect(videoKey({ _id: 'abc', pair_key: 'CRM-001' })).toBe('CRM-001');
    expect(videoKey({ _id: 'abc', pair_key: null })).toBe('abc');
    expect(videoKey({ _id: 'abc' })).toBe('abc');
    expect(videoKey({ _id: 'abc', pair_key: '' })).toBe('abc');
  });
});
