import { describe, expect, it } from 'vitest';
import {
  activeChapterIndex,
  activeCue,
  bufferedFraction,
  CAPTION_CUE_MAX_CHARS,
  CAPTION_LANGUAGES,
  CAPTION_MAX_CUES,
  captionState,
  clampTime,
  cuesToVtt,
  nextCaptionChoice,
  nextPlaybackRate,
  parseVtt,
  pickCaptionLanguage,
  PLAYBACK_RATES,
  playerKeyAction,
  playlistProgress,
  seekBy,
  stepPlaybackRate,
  toCaptionChoice,
  TUTORIAL_LANGUAGES,
  type CaptionCue,
} from '../src';

const cue = (start_ms: number, end_ms: number, text: string): CaptionCue => ({ start_ms, end_ms, text });

describe('caption constants', () => {
  it('captions come in the same two languages a tutorial is recorded in', () => {
    expect(CAPTION_LANGUAGES).toEqual(['en', 'hi']);
    expect(CAPTION_LANGUAGES).toBe(TUTORIAL_LANGUAGES);
  });

  it('caps a cue at 200 characters and a track at 2000 cues', () => {
    expect(CAPTION_CUE_MAX_CHARS).toBe(200);
    expect(CAPTION_MAX_CUES).toBe(2000);
  });
});

describe('parseVtt', () => {
  it('reads a WebVTT file, skipping the header, ids, NOTE, STYLE and REGION blocks and cue settings', () => {
    const source = [
      'WEBVTT - Duncit captions',
      'Kind: captions',
      '',
      'NOTE made by Speech Intelligence',
      '',
      'STYLE',
      '::cue { color: yellow }',
      '',
      'REGION',
      'id:bottom',
      '',
      'intro',
      '00:00:01.000 --> 00:00:03.500 align:start position:10%',
      'Welcome to <b>Duncit</b>',
      '',
      '00:03.500 --> 00:05.000',
      '<v Host>Join a pod</v>',
      'near you',
    ].join('\n');
    expect(parseVtt(source)).toEqual([cue(1000, 3500, 'Welcome to Duncit'), cue(3500, 5000, 'Join a pod\nnear you')]);
  });

  it('reads SRT: comma milliseconds, numeric ids and CRLF line endings', () => {
    const source = '﻿1\r\n00:00:02,250 --> 00:00:04,000\r\nनमस्ते\r\n\r\n2\r\n01:00:00,000 --> 01:00:01,5\r\nLater\r\n';
    expect(parseVtt(source)).toEqual([cue(2250, 4000, 'नमस्ते'), cue(3_600_000, 3_601_500, 'Later')]);
  });

  it('accepts timestamps without milliseconds and old-Mac CR line endings', () => {
    expect(parseVtt('WEBVTT\r\r00:01 --> 00:02\rHi')).toEqual([cue(1000, 2000, 'Hi')]);
  });

  it('turns escaped entities back into text and keeps a literal ampersand', () => {
    expect(parseVtt('00:00.000 --> 00:01.000\nA &amp; B &lt;3 &gt; C&nbsp;D &amp;lt;')).toEqual([cue(0, 1000, 'A & B <3 > C D &lt;')]);
  });

  it('drops cues with a bad time, an end not after the start, or no text', () => {
    const source = [
      '00:00:61.000 --> 00:00:62.000\nseconds over 59',
      'abc --> 00:00:02.000\nbad start',
      '00:00:01.000 --> later\nbad end',
      '00:00:05.000 --> 00:00:05.000\nzero length',
      '00:00:06.000 --> 00:00:05.000\nbackwards',
      '00:00:07.000 --> 00:00:08.000\n<i></i>',
      '00:00:09.000 --> 00:00:10.000',
      'just some words with no timing',
      '00:00:11.000 --> 00:00:12.000\nkept',
    ].join('\n\n');
    expect(parseVtt(source)).toEqual([cue(11_000, 12_000, 'kept')]);
  });

  it('splits blocks on lines holding only spaces and sorts cues by start', () => {
    const source = '00:00:05.000 --> 00:00:06.000\nsecond\n  \n00:00:01.000 --> 00:00:02.000\nfirst';
    expect(parseVtt(source).map((entry) => entry.text)).toEqual(['first', 'second']);
  });

  it('keeps a cue whose text merely starts with a header word', () => {
    expect(parseVtt('00:00.000 --> 00:01.000\nNOTE this down')).toEqual([cue(0, 1000, 'NOTE this down')]);
    expect(parseVtt('NOTES\n00:00.000 --> 00:01.000\nid that looks like a word')).toEqual([cue(0, 1000, 'id that looks like a word')]);
  });

  it('returns nothing for an empty file or a header alone', () => {
    expect(parseVtt('')).toEqual([]);
    expect(parseVtt('WEBVTT\n')).toEqual([]);
  });
});

describe('cuesToVtt', () => {
  it('writes the header alone for no cues', () => {
    expect(cuesToVtt([])).toBe('WEBVTT\n');
  });

  it('writes numbered cues with zero-padded timestamps', () => {
    expect(cuesToVtt([cue(1500, 3_723_045, 'Hello'), cue(4_000_000, 4_000_001, 'Bye')])).toBe(
      'WEBVTT\n\n1\n00:00:01.500 --> 01:02:03.045\nHello\n\n2\n01:06:40.000 --> 01:06:40.001\nBye\n',
    );
  });

  it('escapes markup, removes blank lines inside a cue and floors bad times to zero', () => {
    expect(cuesToVtt([cue(-5, Number.NaN, '  a < b & c --> d\n\n\nnext  ')])).toBe(
      'WEBVTT\n\n1\n00:00:00.000 --> 00:00:00.000\na &lt; b &amp; c --&gt; d\nnext\n',
    );
  });

  it('round-trips through parseVtt', () => {
    const cues = [cue(0, 1200, 'Tom & Jerry <3'), cue(1200, 2500, 'दो\nलाइन')];
    expect(parseVtt(cuesToVtt(cues))).toEqual(cues);
  });
});

describe('activeCue', () => {
  const cues = [cue(1000, 2000, 'a'), cue(2000, 3000, 'b'), cue(5000, 6000, 'c')];

  it('finds the cue on screen, the end being exclusive', () => {
    expect(activeCue(cues, 1000)?.text).toBe('a');
    expect(activeCue(cues, 1999)?.text).toBe('a');
    expect(activeCue(cues, 2000)?.text).toBe('b');
    expect(activeCue(cues, 5500)?.text).toBe('c');
  });

  it('returns null before the first cue, in a gap, after the last and with no cues', () => {
    expect(activeCue(cues, 999)).toBeNull();
    expect(activeCue(cues, 3000)).toBeNull();
    expect(activeCue(cues, 4000)).toBeNull();
    expect(activeCue(cues, 6000)).toBeNull();
    expect(activeCue([], 0)).toBeNull();
  });

  it('returns null for a time that is not a number', () => {
    expect(activeCue(cues, Number.NaN)).toBeNull();
    expect(activeCue(cues, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('playback rates', () => {
  it('offers half to double speed, slowest first', () => {
    expect(PLAYBACK_RATES).toEqual([0.5, 0.75, 1, 1.25, 1.5, 2]);
  });

  it('nextPlaybackRate cycles to the next faster speed and wraps after the fastest', () => {
    expect(nextPlaybackRate(1)).toBe(1.25);
    expect(nextPlaybackRate(1.5)).toBe(2);
    expect(nextPlaybackRate(2)).toBe(0.5);
    expect(nextPlaybackRate(1.1)).toBe(1.25);
    expect(nextPlaybackRate(3)).toBe(0.5);
    expect(nextPlaybackRate(Number.NaN)).toBe(1);
  });

  it('stepPlaybackRate moves one speed and stops at both ends', () => {
    expect(stepPlaybackRate(1, 1)).toBe(1.25);
    expect(stepPlaybackRate(1, -1)).toBe(0.75);
    expect(stepPlaybackRate(2, 1)).toBe(2);
    expect(stepPlaybackRate(0.5, -1)).toBe(0.5);
    expect(stepPlaybackRate(1.1, -1)).toBe(1);
    expect(stepPlaybackRate(Number.NaN, -1)).toBe(1);
  });
});

describe('clampTime and seekBy', () => {
  it('keeps a position between zero and the length', () => {
    expect(clampTime(30, 120)).toBe(30);
    expect(clampTime(-4, 120)).toBe(0);
    expect(clampTime(500, 120)).toBe(120);
  });

  it('only floors at zero while the length is unknown', () => {
    expect(clampTime(500, Number.NaN)).toBe(500);
    expect(clampTime(500, 0)).toBe(500);
    expect(clampTime(500, Number.POSITIVE_INFINITY)).toBe(500);
    expect(clampTime(-1, Number.NaN)).toBe(0);
  });

  it('treats a position that is not a number as the start', () => {
    expect(clampTime(Number.NaN, 120)).toBe(0);
  });

  it('jumps back and forward inside the video', () => {
    expect(seekBy(10, 5, 120)).toBe(15);
    expect(seekBy(3, -5, 120)).toBe(0);
    expect(seekBy(118, 5, 120)).toBe(120);
  });

  it('ignores a current time or a step that is not a number', () => {
    expect(seekBy(Number.NaN, 5, 120)).toBe(5);
    expect(seekBy(10, Number.NaN, 120)).toBe(10);
  });
});

describe('bufferedFraction', () => {
  const ranges = [
    { start: 0, end: 30 },
    { start: 60, end: 90 },
  ];

  it('draws the end of the range the playhead is in as a share of the video', () => {
    expect(bufferedFraction(ranges, 120, 10)).toBe(0.25);
    expect(bufferedFraction(ranges, 120, 60)).toBe(0.75);
    expect(bufferedFraction(ranges, 120, 30)).toBe(0.25);
  });

  it('is zero when the playhead is between loaded ranges or nothing has loaded', () => {
    expect(bufferedFraction(ranges, 120, 45)).toBe(0);
    expect(bufferedFraction([], 120, 0)).toBe(0);
  });

  it('is zero while the length is unknown', () => {
    expect(bufferedFraction(ranges, Number.NaN, 10)).toBe(0);
    expect(bufferedFraction(ranges, 0, 10)).toBe(0);
  });

  it('never draws more than the whole bar', () => {
    expect(bufferedFraction([{ start: 0, end: 130 }], 120, 5)).toBe(1);
  });
});

describe('playerKeyAction', () => {
  it.each([
    [' ', 'toggle'],
    ['k', 'toggle'],
    ['K', 'toggle'],
    ['j', 'back'],
    ['ArrowLeft', 'back'],
    ['L', 'forward'],
    ['ArrowRight', 'forward'],
    ['ArrowUp', 'volumeUp'],
    ['ArrowDown', 'volumeDown'],
    ['m', 'mute'],
    ['F', 'fullscreen'],
    ['c', 'captions'],
    ['<', 'slower'],
    ['>', 'faster'],
    ['0', 'restart'],
    ['Home', 'restart'],
  ])('maps %j to %s', (key, action) => {
    expect(playerKeyAction(key)).toBe(action);
  });

  it('ignores every other key, including look-alike names', () => {
    expect(playerKeyAction('x')).toBeNull();
    expect(playerKeyAction('1')).toBeNull();
    expect(playerKeyAction('Enter')).toBeNull();
    expect(playerKeyAction('home')).toBeNull();
    expect(playerKeyAction('constructor')).toBeNull();
    expect(playerKeyAction('')).toBeNull();
  });
});

describe('pickCaptionLanguage', () => {
  it('keeps the member choice when that track exists', () => {
    expect(pickCaptionLanguage(['en', 'hi'], 'hi', 'en-IN')).toBe('hi');
  });

  it('keeps captions off when the member turned them off', () => {
    expect(pickCaptionLanguage(['en', 'hi'], 'off', 'hi')).toBe('off');
  });

  it('falls back to the UI language when the chosen track is missing or nothing was chosen', () => {
    expect(pickCaptionLanguage(['en'], 'hi', 'en-GB')).toBe('en');
    expect(pickCaptionLanguage(['en', 'hi'], null, ' HI_in ')).toBe('hi');
  });

  it('shows no captions when neither the choice nor the UI language has a track', () => {
    expect(pickCaptionLanguage(['en'], null, 'hi-IN')).toBe('off');
    expect(pickCaptionLanguage([], 'en', 'en')).toBe('off');
    expect(pickCaptionLanguage(['en'], null, '')).toBe('off');
  });
});

describe('toCaptionChoice', () => {
  it('reads back a saved language or off', () => {
    expect(toCaptionChoice('en')).toBe('en');
    expect(toCaptionChoice('hi')).toBe('hi');
    expect(toCaptionChoice('off')).toBe('off');
  });

  it('treats anything else as nothing saved', () => {
    expect(toCaptionChoice(null)).toBeNull();
    expect(toCaptionChoice('fr')).toBeNull();
    expect(toCaptionChoice('EN')).toBeNull();
    expect(toCaptionChoice(1)).toBeNull();
  });
});

describe('nextCaptionChoice', () => {
  it('walks the ready tracks, then off, then back to the first', () => {
    expect(nextCaptionChoice(['en', 'hi'], 'en')).toBe('hi');
    expect(nextCaptionChoice(['en', 'hi'], 'hi')).toBe('off');
    expect(nextCaptionChoice(['en', 'hi'], 'off')).toBe('en');
  });

  it('toggles a single track on and off', () => {
    expect(nextCaptionChoice(['hi'], 'off')).toBe('hi');
    expect(nextCaptionChoice(['hi'], 'hi')).toBe('off');
  });

  it('starts over from the first track when the current one is gone', () => {
    expect(nextCaptionChoice(['en'], 'hi')).toBe('en');
  });

  it('stays off when there is no track', () => {
    expect(nextCaptionChoice([], 'off')).toBe('off');
    expect(nextCaptionChoice([], 'en')).toBe('off');
  });
});

describe('captionState', () => {
  const en = { language: 'en', cues: [cue(1000, 3000, 'Hello'), cue(5000, 6000, 'Bye')] };
  const hi = { language: 'hi', cues: [cue(1000, 3000, 'नमस्ते')] };

  it('offers the ready tracks in a fixed order and shows the line at the playhead', () => {
    expect(captionState([hi, en], null, 'en-IN', 2000)).toEqual({ available: ['en', 'hi'], choice: 'en', line: 'Hello' });
    expect(captionState([hi, en], 'hi', 'en-IN', 1500)).toEqual({ available: ['en', 'hi'], choice: 'hi', line: 'नमस्ते' });
  });

  it('shows nothing between lines', () => {
    expect(captionState([en], 'en', 'en', 4000).line).toBeNull();
  });

  it('shows nothing with captions off, though the tracks stay on offer', () => {
    expect(captionState([en, hi], 'off', 'hi', 2000)).toEqual({ available: ['en', 'hi'], choice: 'off', line: null });
  });

  it('leaves out empty tracks and languages the player does not know', () => {
    expect(captionState([{ language: 'hi', cues: [] }, { language: 'fr', cues: en.cues }], 'hi', 'hi', 2000)).toEqual({ available: [], choice: 'off', line: null });
  });
});

describe('playlistProgress', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('counts done and remaining and points at the neighbours of the current video', () => {
    expect(playlistProgress(ids, new Set(['a', 'c', 'zz']), 'b')).toEqual({ index: 1, total: 4, done: 2, remaining: 2, nextId: 'c', prevId: 'a' });
  });

  it('has no previous on the first video and no next on the last', () => {
    expect(playlistProgress(ids, new Set(), 'a')).toMatchObject({ index: 0, prevId: null, nextId: 'b' });
    expect(playlistProgress(ids, new Set(ids), 'd')).toMatchObject({ index: 3, done: 4, remaining: 0, prevId: 'c', nextId: null });
  });

  it('offers the first video as next when nothing (or an unknown video) is playing', () => {
    expect(playlistProgress(ids, new Set(), null)).toMatchObject({ index: -1, nextId: 'a', prevId: null });
    expect(playlistProgress(ids, new Set(), 'gone')).toMatchObject({ index: -1, nextId: 'a', prevId: null });
  });

  it('is all zeros for an empty playlist', () => {
    expect(playlistProgress([], new Set(['a']), null)).toEqual({ index: -1, total: 0, done: 0, remaining: 0, nextId: null, prevId: null });
  });
});

describe('activeChapterIndex', () => {
  const chapters = [
    { start_sec: 0, title: 'Open the studio' },
    { start_sec: 30, title: 'Set the hours' },
    { start_sec: 75, title: 'Save' },
  ];

  it('is the last chapter that has started by the playhead', () => {
    expect(activeChapterIndex(chapters, 0)).toBe(0);
    expect(activeChapterIndex(chapters, 29.9)).toBe(0);
    expect(activeChapterIndex(chapters, 30)).toBe(1);
    expect(activeChapterIndex(chapters, 400)).toBe(2);
  });

  it('is -1 before the first chapter starts, with no chapters, or with no position', () => {
    expect(activeChapterIndex([{ start_sec: 10, title: 'Late start' }], 5)).toBe(-1);
    expect(activeChapterIndex([], 12)).toBe(-1);
    expect(activeChapterIndex(chapters, Number.NaN)).toBe(-1);
  });
});
