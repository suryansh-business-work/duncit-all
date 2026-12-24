/** The transcript panel's logic: search, the line being said, marking a match, and keeping a row in view. */
import type { CaptionCue, CaptionTrackLike } from '@duncit/utils';
import { describe, expect, it } from 'vitest';
import { activeCueIndex, matchingCues, scrollRowIntoList, splitMatches, transcriptCues } from '../src/learning-player/learningTranscript';

const cue = (start_ms: number, end_ms: number, text: string): CaptionCue => ({ start_ms, end_ms, text });

const cues: CaptionCue[] = [cue(0, 1000, 'Hello World'), cue(1000, 2000, 'second line'), cue(3000, 4000, 'HELLO again')];

describe('matchingCues', () => {
  it('lists the lines that contain the search, whatever the case', () => {
    expect(matchingCues(cues, 'hello')).toEqual([0, 2]);
    expect(matchingCues(cues, 'LINE')).toEqual([1]);
  });

  it('ignores spaces around the search', () => {
    expect(matchingCues(cues, '  WORLD ')).toEqual([0]);
  });

  it('lists every line for an empty or blank search', () => {
    expect(matchingCues(cues, '')).toEqual([0, 1, 2]);
    expect(matchingCues(cues, '   ')).toEqual([0, 1, 2]);
  });

  it('lists none when nothing matches, and for no lines', () => {
    expect(matchingCues(cues, 'zzz')).toEqual([]);
    expect(matchingCues([], 'hello')).toEqual([]);
    expect(matchingCues([], '')).toEqual([]);
  });

  it('matches the text, not a pattern', () => {
    expect(matchingCues([cue(0, 1, 'a.*b'), cue(1, 2, 'axxb')], '.*')).toEqual([0]);
  });
});

describe('activeCueIndex', () => {
  it('is the line being said at that time', () => {
    expect(activeCueIndex(cues, 500)).toBe(0);
    expect(activeCueIndex(cues, 1000)).toBe(1);
    expect(activeCueIndex(cues, 3500)).toBe(2);
  });

  it('is -1 between lines, at the end of a line and before the first', () => {
    expect(activeCueIndex(cues, 2500)).toBe(-1);
    expect(activeCueIndex(cues, 4000)).toBe(-1);
    expect(activeCueIndex([cue(500, 900, 'late')], 100)).toBe(-1);
  });

  it('is -1 for a time that is not a number, and for no lines', () => {
    expect(activeCueIndex(cues, Number.NaN)).toBe(-1);
    expect(activeCueIndex(cues, -1)).toBe(-1);
    expect(activeCueIndex([], 500)).toBe(-1);
  });
});

describe('splitMatches', () => {
  it('is the whole line, unmarked, for an empty or blank search', () => {
    expect(splitMatches('Hello world', '')).toEqual([{ text: 'Hello world', match: false }]);
    expect(splitMatches('Hello world', '   ')).toEqual([{ text: 'Hello world', match: false }]);
    expect(splitMatches('', '')).toEqual([{ text: '', match: false }]);
  });

  it('is the whole line, unmarked, when nothing matches', () => {
    expect(splitMatches('Hello world', 'zzz')).toEqual([{ text: 'Hello world', match: false }]);
  });

  it('marks each match with the line own case, and the text between it', () => {
    expect(splitMatches('Hello world hello', 'HELLO')).toEqual([
      { text: 'Hello', match: true },
      { text: ' world ', match: false },
      { text: 'hello', match: true },
    ]);
  });

  it('makes no empty part for a match at either end', () => {
    expect(splitMatches('world', 'world')).toEqual([{ text: 'world', match: true }]);
    expect(splitMatches('a world', 'world')).toEqual([
      { text: 'a ', match: false },
      { text: 'world', match: true },
    ]);
    expect(splitMatches('world b', 'world')).toEqual([
      { text: 'world', match: true },
      { text: ' b', match: false },
    ]);
  });

  it('takes matches that touch one another, without overlapping them', () => {
    expect(splitMatches('aaaa', 'aa')).toEqual([
      { text: 'aa', match: true },
      { text: 'aa', match: true },
    ]);
    expect(splitMatches('aaa', 'aa')).toEqual([
      { text: 'aa', match: true },
      { text: 'a', match: false },
    ]);
  });

  it('ignores spaces around the search and reads it as text, not a pattern', () => {
    expect(splitMatches('say hi now', ' hi ')).toEqual([
      { text: 'say ', match: false },
      { text: 'hi', match: true },
      { text: ' now', match: false },
    ]);
    expect(splitMatches('a.*b', '.*')).toEqual([
      { text: 'a', match: false },
      { text: '.*', match: true },
      { text: 'b', match: false },
    ]);
  });

  it('has no parts for an empty line that is searched', () => {
    expect(splitMatches('', 'x')).toEqual([]);
  });

  it('puts the parts back together as the line', () => {
    const line = 'The cat and the other cat';
    expect(splitMatches(line, 'cat').map((part) => part.text).join('')).toBe(line);
  });
});

describe('scrollRowIntoList', () => {
  it('leaves the list alone when the row is already in view', () => {
    const list = { scrollTop: 0, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 10, offsetHeight: 20 });
    expect(list.scrollTop).toBe(0);
  });

  it('counts a row on either edge as in view', () => {
    const list = { scrollTop: 50, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 50, offsetHeight: 20 });
    expect(list.scrollTop).toBe(50);
    scrollRowIntoList(list, { offsetTop: 130, offsetHeight: 20 });
    expect(list.scrollTop).toBe(50);
  });

  it('centres a row below the view', () => {
    const list = { scrollTop: 0, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 150, offsetHeight: 20 });
    expect(list.scrollTop).toBe(110);
  });

  it('centres a row above the view', () => {
    const list = { scrollTop: 200, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 100, offsetHeight: 20 });
    expect(list.scrollTop).toBe(60);
  });

  it('moves a row that is only partly in view', () => {
    const list = { scrollTop: 0, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 90, offsetHeight: 20 });
    expect(list.scrollTop).toBe(50);
  });

  it('never scrolls above the top of the list', () => {
    const list = { scrollTop: 100, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 10, offsetHeight: 20 });
    expect(list.scrollTop).toBe(0);
  });

  it('puts the top of a row that is taller than the list in the middle', () => {
    const list = { scrollTop: 0, clientHeight: 100 };
    scrollRowIntoList(list, { offsetTop: 300, offsetHeight: 200 });
    expect(list.scrollTop).toBe(350);
  });
});

describe('transcriptCues', () => {
  const english = [cue(0, 1000, 'one')];
  const hindi = [cue(0, 1000, 'ek')];
  const tracks: CaptionTrackLike[] = [
    { language: 'en-US', cues: english },
    { language: 'hi-IN', cues: hindi },
  ];

  it('follows the subtitles when they are on', () => {
    const shown = [cue(0, 500, 'shown')];
    expect(transcriptCues(tracks, shown, 'hi')).toBe(shown);
  });

  it('shows the track in the language being watched when the subtitles are off', () => {
    expect(transcriptCues(tracks, [], 'hi')).toBe(hindi);
    expect(transcriptCues(tracks, [], 'en')).toBe(english);
  });

  it('shows the first track when none is in that language', () => {
    expect(transcriptCues(tracks, [], 'fr')).toBe(english);
    expect(transcriptCues([{ language: 'fr', cues: hindi }, ...tracks], [], 'de')).toBe(hindi);
  });

  it('is empty with no tracks, and for a matching track without lines', () => {
    expect(transcriptCues([], [], 'en')).toEqual([]);
    expect(transcriptCues([{ language: 'en', cues: [] }], [], 'en')).toEqual([]);
  });
});

describe('splitMatches — letters whose lower case is longer', () => {
  it('marks the letters the viewer searched, not a shifted stretch', () => {
    expect(splitMatches('İstanbul is big', 'big')).toEqual([
      { text: 'İstanbul is ', match: false },
      { text: 'big', match: true },
    ]);
  });

  it('matches any case and takes the text as it was written', () => {
    expect(splitMatches('Fast FAST fast', 'fast').map((part) => part.text)).toEqual(['Fast', ' ', 'FAST', ' ', 'fast']);
  });

  it('takes characters that mean something in a pattern as plain text', () => {
    expect(splitMatches('Is 1+1 two?', '1+1')).toEqual([
      { text: 'Is ', match: false },
      { text: '1+1', match: true },
      { text: ' two?', match: false },
    ]);
  });
});
