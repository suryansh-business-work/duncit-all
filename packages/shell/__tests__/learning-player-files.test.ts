/** What the download and share menus make: file names, .srt and transcript text, links, and saving a file. */
import type { CaptionCue } from '@duncit/utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cuesToSrt,
  fileNameFor,
  learningShareUrl,
  saveBlob,
  saveLink,
  saveText,
  transcriptText,
  whatsappShareUrl,
} from '../src/learning-player/learningFiles';

const cue = (start_ms: number, end_ms: number, text: string): CaptionCue => ({ start_ms, end_ms, text });

describe('fileNameFor', () => {
  it('names the file after the title', () => {
    expect(fileNameFor('My Video', 'mp4')).toBe('My Video.mp4');
    expect(fileNameFor('हिंदी वीडियो', 'srt')).toBe('हिंदी वीडियो.srt');
  });

  it('turns the characters a file system refuses into spaces, and tidies the spaces', () => {
    expect(fileNameFor('a/b\\c:d*e?f"g<h>i|j', 'txt')).toBe('a b c d e f g h i j.txt');
    expect(fileNameFor('  Part   1:   Intro  ', 'txt')).toBe('Part 1 Intro.txt');
  });

  it('drops control characters', () => {
    expect(fileNameFor('a\u0000b\tc\nd\u001fe', 'txt')).toBe('abcde.txt');
  });

  it('falls back to "learning" when nothing printable is left', () => {
    expect(fileNameFor('', 'pdf')).toBe('learning.pdf');
    expect(fileNameFor('   ', 'pdf')).toBe('learning.pdf');
    expect(fileNameFor('///:::', 'pdf')).toBe('learning.pdf');
    expect(fileNameFor('\u0001\u0002', 'pdf')).toBe('learning.pdf');
  });

  it('keeps at most 80 characters of the title, without a trailing space', () => {
    expect(fileNameFor('a'.repeat(100), 'mp4')).toBe(`${'a'.repeat(80)}.mp4`);
    expect(fileNameFor(`${'a'.repeat(79)} ${'b'.repeat(10)}`, 'mp4')).toBe(`${'a'.repeat(79)}.mp4`);
  });
});

describe('cuesToSrt', () => {
  it('is empty with no lines', () => {
    expect(cuesToSrt([])).toBe('');
  });

  it('numbers the lines and writes the times with a comma before the milliseconds', () => {
    expect(cuesToSrt([cue(0, 1500, '  Hi there ')])).toBe('1\n00:00:00,000 --> 00:00:01,500\nHi there\n');
  });

  it('puts a blank line between cues', () => {
    expect(cuesToSrt([cue(0, 1000, 'one'), cue(1000, 2000, 'two')])).toBe('1\n00:00:00,000 --> 00:00:01,000\none\n\n2\n00:00:01,000 --> 00:00:02,000\ntwo\n');
  });

  it('writes hours, minutes, seconds and milliseconds', () => {
    expect(cuesToSrt([cue(3_723_456, 59_999, 'x')])).toBe('1\n01:02:03,456 --> 00:00:59,999\nx\n');
    expect(cuesToSrt([cue(60_000, 3_600_000, 'x')])).toBe('1\n00:01:00,000 --> 01:00:00,000\nx\n');
  });

  it('drops fractions of a millisecond, and writes a bad time as zero', () => {
    expect(cuesToSrt([cue(1999.9, -5, 'x')])).toBe('1\n00:00:01,999 --> 00:00:00,000\nx\n');
    expect(cuesToSrt([cue(Number.NaN, Number.POSITIVE_INFINITY, 'x')])).toBe('1\n00:00:00,000 --> 00:00:00,000\nx\n');
  });

  it('keeps a line break inside a cue', () => {
    expect(cuesToSrt([cue(0, 1000, 'first\nsecond')])).toBe('1\n00:00:00,000 --> 00:00:01,000\nfirst\nsecond\n');
  });
});

describe('transcriptText', () => {
  it('is the title, a blank line, then each line with the time it is said at', () => {
    expect(transcriptText('Intro', [cue(0, 1000, 'Hello'), cue(65_000, 70_000, 'World')])).toBe('Intro\n\n[0:00] Hello\n[1:05] World\n');
  });

  it('writes an hour as h:mm:ss', () => {
    expect(transcriptText('T', [cue(3_700_000, 3_705_000, 'late')])).toBe('T\n\n[1:01:40] late\n');
  });

  it('joins a cue that runs over several lines, and trims it', () => {
    expect(transcriptText('T', [cue(0, 1, ' one \n two\n\nthree ')])).toBe('T\n\n[0:00] one two three\n');
  });

  it('is only the title for no lines', () => {
    expect(transcriptText('T', [])).toBe('T\n\n\n');
  });
});

describe('learningShareUrl', () => {
  const base = 'https://app.duncit.com/learnings';

  it('is the base itself with no options', () => {
    expect(learningShareUrl(base)).toBe(base);
    expect(learningShareUrl(base, {})).toBe(base);
  });

  it('adds the second and the playlist', () => {
    expect(learningShareUrl(base, { t: 90, list: 'abc' })).toBe(`${base}?t=90&list=abc`);
  });

  it('drops the fraction of a second', () => {
    expect(learningShareUrl(base, { t: 90.9 })).toBe(`${base}?t=90`);
  });

  it('adds a second only from the first one on', () => {
    expect(learningShareUrl(base, { t: 1 })).toBe(`${base}?t=1`);
    expect(learningShareUrl(base, { t: 0.99 })).toBe(base);
    expect(learningShareUrl(base, { t: 0 })).toBe(base);
    expect(learningShareUrl(base, { t: -4 })).toBe(base);
    expect(learningShareUrl(base, { t: null })).toBe(base);
    expect(learningShareUrl(base, { t: undefined })).toBe(base);
  });

  it('adds no playlist for an empty or missing one', () => {
    expect(learningShareUrl(base, { list: '' })).toBe(base);
    expect(learningShareUrl(base, { list: null })).toBe(base);
  });

  it('replaces the time, playlist and comment a base already carries, and keeps the rest', () => {
    const crowded = `${base}?x=1&t=5&list=old&c=3#top`;
    expect(learningShareUrl(crowded)).toBe(`${base}?x=1#top`);
    expect(learningShareUrl(crowded, { t: 20, list: 'new' })).toBe(`${base}?x=1&t=20&list=new#top`);
  });
});

describe('whatsappShareUrl', () => {
  it('opens the WhatsApp chooser with the text and the link, encoded', () => {
    const url = whatsappShareUrl('Watch this', 'https://x.com/a?t=5&b=1');
    expect(url).toBe('https://wa.me/?text=Watch%20this%20https%3A%2F%2Fx.com%2Fa%3Ft%3D5%26b%3D1');
    expect(decodeURIComponent(url.split('?text=')[1] ?? '')).toBe('Watch this https://x.com/a?t=5&b=1');
  });
});

describe('saving a file', () => {
  type Clicked = { href: string; download: string; rel: string; target: string; attached: boolean };
  let clicked: Clicked[];
  const createObjectURL = vi.fn((blob: Blob) => `blob:test-${blob.size}`);
  const revokeObjectURL = vi.fn();
  const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

  beforeEach(() => {
    vi.useFakeTimers();
    clicked = [];
    vi.spyOn(HTMLElement.prototype, 'click').mockImplementation(function click(this: HTMLElement) {
      const link = this as HTMLAnchorElement;
      clicked.push({ href: link.href, download: link.download, rel: link.rel, target: link.target, attached: link.isConnected });
    });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectURL });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: original.create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: original.revoke });
  });

  describe('saveLink', () => {
    it('clicks a link that downloads in a new tab, then takes it off the page', () => {
      saveLink('https://cdn.duncit.com/video.mp4', 'Video.mp4');
      expect(clicked).toEqual([{ href: 'https://cdn.duncit.com/video.mp4', download: 'Video.mp4', rel: 'noopener', target: '_blank', attached: true }]);
      expect(document.querySelectorAll('a')).toHaveLength(0);
    });

    it('stays in the same tab when asked', () => {
      saveLink('https://cdn.duncit.com/video.mp4', 'Video.mp4', false);
      expect(clicked).toHaveLength(1);
      expect(clicked[0]?.target).toBe('');
    });
  });

  describe('saveBlob', () => {
    it('saves the blob through an object URL in the same tab', () => {
      const blob = new Blob(['hello']);
      saveBlob(blob, 'a.bin');
      expect(createObjectURL).toHaveBeenCalledWith(blob);
      expect(clicked).toEqual([{ href: 'blob:test-5', download: 'a.bin', rel: 'noopener', target: '', attached: true }]);
      expect(document.querySelectorAll('a')).toHaveLength(0);
    });

    it('lets the object URL go ten seconds later, not before', () => {
      saveBlob(new Blob(['hello']), 'a.bin');
      vi.advanceTimersByTime(9_999);
      expect(revokeObjectURL).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(revokeObjectURL).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-5');
    });
  });

  describe('saveText', () => {
    it('saves text as a UTF-8 plain-text file', () => {
      saveText('héllo', 'a.txt');
      const blob = createObjectURL.mock.calls[0]?.[0];
      expect(blob?.type).toBe('text/plain;charset=utf-8');
      expect(blob?.size).toBe(6);
      expect(clicked[0]).toMatchObject({ download: 'a.txt', target: '' });
    });

    it('saves it under the type it is given', () => {
      saveText('1\n', 'a.srt', 'application/x-subrip');
      expect(createObjectURL.mock.calls[0]?.[0].type).toBe('application/x-subrip;charset=utf-8');
    });
  });
});
