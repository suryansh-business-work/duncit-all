import { autoEdit, clipsWithoutIdle, zoomsFor, type RecordedFacts } from '../../studio/simulatorAutoEdit';
import { placeLines } from '../../studio/simulatorNarration';
import {
  MAX_CUE_CHARS,
  TIMELINE_LIMITS,
  cleanTimeline,
  clipLength,
  contentLength,
  timelineLength,
  toContentTimes,
  toSrt,
  type KnownMedia,
  type Timeline,
} from '../../studio/simulatorTimeline';

const REC = 'a'.repeat(24);
const OTHER = 'b'.repeat(24);
const media: KnownMedia = {
  recordings: new Map([
    [REC, 10_000],
    [OTHER, 4_000],
  ]),
  assets: new Map([
    ['song', 5_000],
    ['picture', 0],
    ['unread', 0],
  ]),
};
const clip = (over: Record<string, unknown> = {}) => ({ id: 'c1', recording_id: REC, start_ms: 0, end_ms: 10_000, ...over });
const clean = (raw: Record<string, unknown>): Timeline => cleanTimeline({ clips: [clip()], ...raw }, media);

describe('cleanTimeline', () => {
  it.each([[null], [undefined], ['text'], [12], [{}], [{ clips: 'no', captions: 5, brand: [], touches: null }]])('makes a valid empty timeline of %p', (raw) => {
    const timeline = cleanTimeline(raw, media);
    expect(timeline).toMatchObject({
      width: 1080,
      height: 1920,
      fps: 30,
      background: '#101014',
      clips: [],
      texts: [],
      captions: { enabled: true, style: 'BOX', language: 'en', cues: [] },
      touches: { enabled: true, color: '#F82C2E' },
      brand: { color: '#F82C2E', watermark: false, intro: { enabled: false, title: '', subtitle: '', duration_ms: 2000 }, outro: { enabled: false } },
    });
    expect(timelineLength(timeline)).toBe(0);
  });

  it.each([
    ['width', 320, 320],
    ['width', 3840, 3840],
    ['width', 318, 1080],
    ['width', 3842, 1080],
    ['width', 401, 1080],
    ['height', 318, 1920],
    ['height', 3840, 3840],
    ['height', 3842, 1920],
    ['fps', 24, 24],
    ['fps', 60, 60],
    ['fps', 25, 30],
    ['background', '#abcdef', '#abcdef'],
    ['background', 'red', '#101014'],
  ] as const)('holds %s %p to its bounds', (key, value, kept) => {
    expect(clean({ [key]: value })[key]).toBe(kept);
  });

  it('keeps a clip as it is when everything on it is right', () => {
    const whole = {
      id: 'c-1',
      recording_id: REC,
      start_ms: 100,
      end_ms: 900,
      speed: 2,
      volume: 0.5,
      fit: 'COVER',
      frame: 'PHONE',
      transition: 'FADE',
      transition_ms: 300,
      crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.6 },
    };
    expect(clean({ clips: [whole] }).clips).toEqual([whole]);
  });

  it('puts a clip with wrong parts back inside its bounds', () => {
    const wrong = { id: 'not an id!', speed: 9, volume: 3, fit: 'STRETCH', frame: 'WATCH', transition: 'SPIN', transition_ms: 2001, crop: 'all', start_ms: 10.4 };
    const [kept] = clean({ clips: [clip(wrong)] }).clips;
    expect(kept).toMatchObject({ speed: 1, volume: 1, fit: 'CONTAIN', frame: 'NONE', transition: 'NONE', transition_ms: 0, crop: null, start_ms: 10 });
    expect(kept.id).toMatch(/^[\w-]{8}$/);
    const [cropped] = clean({ clips: [clip({ speed: 0.25, crop: { x: -1, y: 2, width: 'w', height: 0.4 } })] }).clips;
    expect(cropped).toMatchObject({ speed: 0.25, crop: { x: 0, y: 0, width: 0, height: 0.4 } });
    expect(clean({ clips: [clip({ speed: 0.24 })] }).clips[0].speed).toBe(1);
  });

  it('drops a clip of a recording this video does not have, and cuts one at the end of its recording', () => {
    const { clips } = clean({ clips: [clip({ recording_id: 'c'.repeat(24) }), clip({ recording_id: 'x' }), clip({ end_ms: 60_000 })] });
    expect(clips).toHaveLength(1);
    expect(clips[0].end_ms).toBe(10_000);
  });

  it('drops a clip shorter than a tenth of a second, backwards, or past the fifteen minutes', () => {
    const count = (over: Record<string, unknown>) => clean({ clips: [clip(over)] }).clips.length;
    expect(count({ end_ms: 99 })).toBe(0);
    expect(count({ end_ms: 100 })).toBe(1);
    expect(count({ start_ms: 500, end_ms: 200 })).toBe(0);
    expect(count({ end_ms: TIMELINE_LIMITS.totalMs })).toBe(1);
    expect(count({ end_ms: TIMELINE_LIMITS.totalMs + 1 })).toBe(0);
    expect(count({ end_ms: -5 })).toBe(0);
  });

  it.each([
    ['clips', 80, (n: number) => clip({ id: `c${n}`, end_ms: 200 })],
    ['texts', 60, (n: number) => ({ id: `t${n}`, start_ms: 0, end_ms: 10, text: 'Hi' })],
    ['zooms', 60, (n: number) => ({ id: `z${n}`, start_ms: 0, end_ms: 10 })],
    ['blurs', 40, (n: number) => ({ id: `b${n}`, start_ms: 0, end_ms: 10 })],
    ['images', 20, (n: number) => ({ id: `i${n}`, start_ms: 0, end_ms: 10, asset_id: 'picture' })],
    ['audio', 60, (n: number) => ({ id: `a${n}`, start_ms: 0, duration_ms: 10, asset_id: 'song' })],
    ['markers', 60, (n: number) => ({ at_ms: n, label: 'Here' })],
  ] as const)('keeps at most its limit of %s', (key, max, row) => {
    const rows = Array.from({ length: max + 5 }, (_, n) => row(n));
    expect(clean({ [key]: ['not a row', ...rows] })[key]).toHaveLength(max);
  });

  it('keeps at most 400 captions', () => {
    const cues = Array.from({ length: 405 }, (_, n) => ({ start_ms: n, end_ms: n + 5, text: 'Hi' }));
    expect(clean({ captions: { cues } }).captions.cues).toHaveLength(400);
  });

  it('clips what is laid over the content to its end, and drops what starts after it', () => {
    const spans = [
      { id: 'in', start_ms: 9_000, end_ms: 99_000 },
      { id: 'out', start_ms: 10_000, end_ms: 11_000 },
      { id: 'empty', start_ms: 5_000, end_ms: 5_000 },
    ];
    const timeline = clean({
      texts: spans.map((entry) => ({ ...entry, text: 'Hello' })),
      zooms: spans,
      blurs: spans,
      images: spans.map((entry) => ({ ...entry, asset_id: 'picture' })),
      captions: { cues: spans.map((entry) => ({ ...entry, text: 'Hello' })) },
    });
    for (const kept of [timeline.texts, timeline.zooms, timeline.blurs, timeline.images, timeline.captions.cues]) {
      expect(kept).toHaveLength(1);
      expect(kept[0]).toMatchObject({ start_ms: 9_000, end_ms: 10_000 });
    }
  });

  it('sets wrong parts of an overlay back, and drops one without words', () => {
    const span = { id: 'x', start_ms: 0, end_ms: 1_000 };
    const picture = { ...span, asset_id: 'picture' };
    const timeline = clean({
      texts: [
        { ...span, text: '  Hi ', position: 'LEFT', style: 'LOUD', animation: 'SPIN' },
        { ...span, text: '   ' },
        { ...span, text: 'a'.repeat(221) },
      ],
      zooms: [
        { ...span, x: 2, y: 0.5, scale: 5 },
        { ...span, scale: 4 },
      ],
      blurs: [
        { ...span, strength: 61, width: 0.5 },
        { ...span, strength: 4 },
      ],
      images: [{ ...picture, width: 0.02, opacity: 2 }, { ...picture, width: 1, opacity: 0 }, picture, { ...picture, asset_id: 'somebody-elses' }],
    });
    expect(timeline.texts).toEqual([{ ...span, text: 'Hi', position: 'BOTTOM', style: 'SUBTITLE', animation: 'FADE' }]);
    expect(timeline.zooms).toEqual([
      { ...span, x: 0, y: 0.5, scale: 1.4 },
      { ...span, x: 0, y: 0, scale: 4 },
    ]);
    expect(timeline.blurs.map((entry) => entry.strength)).toEqual([20, 4]);
    expect(timeline.images.map(({ width, opacity }) => ({ width, opacity }))).toEqual([
      { width: 0.2, opacity: 1 },
      { width: 1, opacity: 0 },
      { width: 0.2, opacity: 1 },
    ]);
  });

  it('keeps a caption as long as the longest spoken line, and no longer, in order of time', () => {
    const cues = [
      { start_ms: 5_000, end_ms: 6_000, text: 'second' },
      { start_ms: 0, end_ms: 1_000, text: 'a'.repeat(MAX_CUE_CHARS) },
      { start_ms: 0, end_ms: 1_000, text: 'a'.repeat(MAX_CUE_CHARS + 1) },
    ];
    const { captions } = clean({ captions: { enabled: 'yes', style: 'NEON', language: 'a language', cues } });
    expect(captions).toMatchObject({ enabled: true, style: 'BOX' });
    expect(captions.cues.map((cue) => cue.text.length)).toEqual([MAX_CUE_CHARS, 6]);
    expect(clean({ captions: { enabled: false, style: 'PLAIN', language: 'hi', cues: [] } }).captions).toEqual({ enabled: false, style: 'PLAIN', language: 'hi', cues: [] });
    expect(clean({ captions: { language: 'a-language-name' } }).captions.language).toBe('en');
  });

  it('plays a sound no longer than the content, nor than what is left of the sound', () => {
    const sound = (over: Record<string, unknown>) => ({ id: 'a1', asset_id: 'song', kind: 'MUSIC', start_ms: 0, offset_ms: 0, duration_ms: 60_000, volume: 1, fade_in_ms: 0, fade_out_ms: 0, ...over });
    const lengths = (...entries: Record<string, unknown>[]) => clean({ audio: entries.map(sound) }).audio.map((entry) => entry.duration_ms);
    expect(lengths({})).toEqual([5_000]);
    expect(lengths({ start_ms: 8_000 })).toEqual([2_000]);
    expect(lengths({ offset_ms: 4_000 })).toEqual([1_000]);
    expect(lengths({ offset_ms: 5_000 }, { offset_ms: 6_000 })).toEqual([]);
    expect(lengths({ start_ms: 10_000 })).toEqual([]);
    expect(lengths({ duration_ms: 0 })).toEqual([]);
    expect(lengths({ asset_id: 'not-ours' })).toEqual([]);
    // Its length could not be read, so only the content bounds it.
    expect(lengths({ asset_id: 'unread', start_ms: 1_000, duration_ms: 20_000 })).toEqual([9_000]);
    const [wrong] = clean({ audio: [sound({ kind: 'NOISE', volume: -1, fade_in_ms: 5_001, fade_out_ms: 'x' })] }).audio;
    expect(wrong).toMatchObject({ kind: 'VOICE', volume: 1, fade_in_ms: 0, fade_out_ms: 0 });
  });

  it('keeps markers inside the content, in order', () => {
    const markers = [
      { at_ms: 10_000, label: 'End' },
      { at_ms: 500, label: 'Start' },
      { at_ms: 10_001, label: 'After' },
      { at_ms: 5, label: ' ' },
    ];
    expect(clean({ markers }).markers).toEqual([
      { at_ms: 500, label: 'Start' },
      { at_ms: 10_000, label: 'End' },
    ]);
  });

  it('counts the intro and the outro only when they are on, and holds them to their length', () => {
    const brand = (intro: unknown, outro: unknown) => clean({ brand: { color: '#000000', watermark: true, intro, outro } });
    const card = { enabled: true, title: 'Duncit', subtitle: '', duration_ms: 1_500 };
    expect(timelineLength(brand(card, { ...card, enabled: false }))).toBe(11_500);
    expect(timelineLength(brand(card, { ...card, duration_ms: 8_000 }))).toBe(19_500);
    expect(brand({ ...card, duration_ms: 8_001 }, { ...card, duration_ms: 799, title: 'a'.repeat(81) }).brand).toMatchObject({
      intro: { duration_ms: 2_000 },
      outro: { duration_ms: 2_000, title: '' },
    });
    expect(clean({ brand: { color: 'red', watermark: 'x', intro: 'none', outro: card } }).brand.intro.enabled).toBe(false);
    expect(clean({ touches: { enabled: false, color: 'blue' } }).touches).toEqual({ enabled: false, color: '#F82C2E' });
  });
});

describe('times', () => {
  const { clips } = clean({ clips: [clip({ end_ms: 4_000, speed: 2 }), clip({ id: 'c2', recording_id: OTHER, end_ms: 1_000 }), clip({ id: 'c3', start_ms: 1_000, end_ms: 3_000 })] });

  it('measures a clip by its speed, and the content by its clips', () => {
    expect(clips.map(clipLength)).toEqual([2_000, 1_000, 2_000]);
    expect(contentLength({ clips })).toBe(5_000);
  });

  it('finds a moment in every clip that plays it, and in none that does not', () => {
    expect(toContentTimes(clips, REC, 2_000)).toEqual([1_000, 4_000]);
    expect(toContentTimes(clips, REC, 4_000)).toEqual([]);
    expect(toContentTimes(clips, OTHER, 0)).toEqual([2_000]);
  });
});

describe('toSrt', () => {
  it('writes numbered lines with hours, minutes, seconds and thousandths, moved by the intro', () => {
    const cues = [
      { start_ms: 0, end_ms: 1_234, text: 'Hello' },
      { start_ms: 3_599_000, end_ms: 3_661_500, text: 'Bye' },
    ];
    expect(toSrt(cues, 2_000)).toBe('1\n00:00:02,000 --> 00:00:03,234\nHello\n\n2\n01:00:01,000 --> 01:01:03,500\nBye\n');
    expect(toSrt(cues.slice(0, 1))).toBe('1\n00:00:00,000 --> 00:00:01,234\nHello\n');
    expect(toSrt([{ start_ms: 0, end_ms: 10, text: 'x' }], -50)).toContain('00:00:00,000 --> 00:00:00,000');
    expect(toSrt([])).toBe('');
  });
});

const recorded = (over: Partial<RecordedFacts> = {}): RecordedFacts => ({ recording_id: REC, duration_ms: 20_000, width: 1080, height: 1920, idle: [], interactions: [], markers: [], ...over });
const spansOf = (made: { start_ms: number; end_ms: number }[]) => made.map(({ start_ms, end_ms }) => [start_ms, end_ms]);

describe('clipsWithoutIdle', () => {
  it('leaves a recording with no long wait whole', () => {
    expect(spansOf(clipsWithoutIdle(recorded()))).toEqual([[0, 20_000]]);
    // 1799 ms leaves 899 to cut once both ends are kept: not worth a cut.
    expect(spansOf(clipsWithoutIdle(recorded({ idle: [{ start_ms: 1_000, end_ms: 2_799 }] })))).toEqual([[0, 20_000]]);
  });

  it('cuts a long wait and keeps 450 ms on both sides', () => {
    const clips = clipsWithoutIdle(recorded({ idle: [{ start_ms: 1_000, end_ms: 2_800 }] }));
    expect(spansOf(clips)).toEqual([
      [0, 1_450],
      [2_350, 20_000],
    ]);
    expect(clips.map((entry) => entry.id)).toEqual(['c1', 'c2']);
  });

  it('copes with waits out of order, over each other, and at the very end', () => {
    const idle = [
      { start_ms: 17_000, end_ms: 20_450 },
      { start_ms: 1_000, end_ms: 8_000 },
      { start_ms: 2_000, end_ms: 6_000 },
    ];
    expect(spansOf(clipsWithoutIdle(recorded({ idle })))).toEqual([
      [0, 1_450],
      [7_550, 17_450],
    ]);
  });
});

describe('zoomsFor', () => {
  const video = { width: 1080, height: 1920 };
  const clips = clipsWithoutIdle(recorded());
  const press = (at_ms: number, x = 0.5, y = 0.5, type = 'CLICK') => ({ at_ms, type, x, y });

  it('zooms from just before a press to after it, and not for typing', () => {
    const zooms = zoomsFor(recorded({ interactions: [press(5_000, 0.2, 0.8), press(9_000, 0, 0, 'CHANGE')] }), clips, video);
    expect(zooms).toEqual([{ id: 'z1', start_ms: 4_750, end_ms: 6_500, x: 0.2, y: 0.8, scale: 1.35 }]);
  });

  it('puts the press where it is in a frame of another shape', () => {
    const [zoom] = zoomsFor(recorded({ interactions: [press(5_000, 0, 0)] }), clips, { width: 1920, height: 1920 });
    expect(zoom.x).toBeCloseTo((1 - 1080 / 1920) / 2);
    expect(zoom.y).toBe(0);
  });

  it('covers presses at almost the same moment with one zoom, and ends one where the next begins', () => {
    const interactions = [press(8_000), press(5_200), press(5_000), press(6_000)];
    expect(spansOf(zoomsFor(recorded({ interactions }), clips, video))).toEqual([
      [4_750, 5_750],
      [5_750, 7_500],
      [7_750, 9_500],
    ]);
  });

  it('stays inside the content, and leaves out a press at its very end', () => {
    expect(spansOf(zoomsFor(recorded({ interactions: [press(100), press(19_000)] }), clips, video))).toEqual([
      [0, 1_600],
      [18_750, 20_000],
    ]);
    expect(zoomsFor(recorded({ interactions: [press(19_980)] }), clips, video)).toEqual([]);
  });
});

describe('autoEdit', () => {
  const current = clean({
    texts: [{ id: 'mine', start_ms: 0, end_ms: 500, text: 'Mine' }],
    zooms: [{ id: 'mine', start_ms: 0, end_ms: 500 }],
    audio: [{ id: 'a1', asset_id: 'song', start_ms: 0, duration_ms: 1_000 }],
    markers: [{ at_ms: 5, label: 'Mine' }],
  });
  const source = recorded({
    idle: [{ start_ms: 2_000, end_ms: 6_000 }],
    interactions: [{ at_ms: 1_000, type: 'CLICK', x: 0.5, y: 0.5 }],
    markers: [
      { at_ms: 19_500, label: 'End' },
      { at_ms: 500, label: 'Sign in' },
      { at_ms: 4_000, label: 'In a wait that was cut' },
    ],
  });

  it('cuts, zooms and makes a title of every chapter still in the video', () => {
    const made = autoEdit(current, [source], { remove_idle: true, zoom_on_actions: true, chapters: true });
    expect(spansOf(made.clips)).toEqual([
      [0, 2_450],
      [5_550, 20_000],
    ]);
    expect(made.zooms).toHaveLength(1);
    expect(made.markers).toEqual([
      { at_ms: 500, label: 'Sign in' },
      { at_ms: 16_400, label: 'End' },
    ]);
    expect(made.texts).toEqual([
      { id: 't1', start_ms: 500, end_ms: 2_700, text: 'Sign in', position: 'TOP', style: 'TITLE', animation: 'SLIDE_UP' },
      { id: 't2', start_ms: 16_400, end_ms: 16_900, text: 'End', position: 'TOP', style: 'TITLE', animation: 'SLIDE_UP' },
    ]);
    expect(made.audio).toEqual(current.audio);
  });

  it('puts every recording after the one before it, with its own zooms and chapters', () => {
    const second = { ...source, recording_id: OTHER, duration_ms: 4_000, idle: [], interactions: [{ at_ms: 3_000, type: 'CLICK', x: 0, y: 1 }], markers: [{ at_ms: 100, label: 'Next' }] };
    const made = autoEdit(current, [source, second], { remove_idle: true, zoom_on_actions: true, chapters: true });
    expect(made.clips.map((entry) => [entry.id, entry.recording_id, entry.start_ms, entry.end_ms])).toEqual([
      ['c1', REC, 0, 2_450],
      ['c2', REC, 5_550, 20_000],
      ['c3', OTHER, 0, 4_000],
    ]);
    // The first recording is 16.9 s once its wait is cut.
    expect(made.zooms.map(({ id, start_ms, end_ms }) => [id, start_ms, end_ms])).toEqual([
      ['z1', 750, 2_500],
      ['z2', 19_650, 20_900],
    ]);
    expect(made.texts.map(({ id, start_ms, text }) => [id, start_ms, text])).toEqual([
      ['t1', 500, 'Sign in'],
      ['t2', 16_400, 'End'],
      ['t3', 17_000, 'Next'],
    ]);
    expect(made.markers.map((marker) => marker.at_ms)).toEqual([500, 16_400, 17_000]);
    expect(made.texts[1].end_ms).toBe(16_900);
  });

  it('changes only what it was asked to', () => {
    const made = autoEdit(current, [source], { remove_idle: false, zoom_on_actions: false, chapters: false });
    expect(spansOf(made.clips)).toEqual([[0, 20_000]]);
    expect(made).toMatchObject({ zooms: current.zooms, texts: current.texts, markers: current.markers });
  });
});

describe('placeLines', () => {
  it('starts each line at its moment, or as soon as the line before it is done', () => {
    const lines = [
      { at_ms: 0, duration_ms: 3_000 },
      { at_ms: 1_000, duration_ms: 2_000 },
      { at_ms: 9_000, duration_ms: 500 },
    ];
    expect(placeLines(lines, 10_000)).toEqual([
      { start_ms: 0, duration_ms: 3_000 },
      { start_ms: 3_200, duration_ms: 2_000 },
      { start_ms: 9_000, duration_ms: 500 },
    ]);
  });

  it('cuts a line at the end of the video, and leaves one past it with nothing', () => {
    const lines = [
      { at_ms: 8_000, duration_ms: 5_000 },
      { at_ms: 9_000, duration_ms: 1_000 },
    ];
    expect(placeLines(lines, 10_000)).toEqual([
      { start_ms: 8_000, duration_ms: 2_000 },
      { start_ms: 10_200, duration_ms: 0 },
    ]);
  });
});
