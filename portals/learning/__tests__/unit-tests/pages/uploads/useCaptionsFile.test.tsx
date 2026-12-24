import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/shell';
import { LEARNING_PORTAL_LOGGER } from '../../../../src/lib/learning';
import { captionMessages, useCaptionsFile } from '../../../../src/pages/uploads/upload-dialog/useCaptionsFile';

/** A captions file whose text is `content` (jsdom's File has no text()). */
const captionsFile = (name: string, content: string | Error) =>
  Object.assign(new File([''], name), { text: () => (content instanceof Error ? Promise.reject(content) : Promise.resolve(content)) });

const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello\n\n00:00:04.000 --> 00:00:06.500\nWorld\n';
const SRT = '1\n00:00:01,000 --> 00:00:03,000\nHello\n\n2\n00:00:04,000 --> 00:00:06,500\nWorld\n';
const OVERLAPPING = '1\n00:00:01,000 --> 00:00:05,000\nFirst\n\n2\n00:00:03,000 --> 00:00:06,000\nSecond\n';

const load = async (file: File) => {
  const hook = renderHook(() => useCaptionsFile());
  await act(async () => hook.result.current.load(file));
  return hook;
};

describe('the captions file', () => {
  it('reads a VTT file into timed lines and holds it with its name', async () => {
    const { result } = await load(captionsFile('en.vtt', VTT));
    expect(result.current.error).toBeNull();
    expect(result.current.draft).toEqual({
      fileName: 'en.vtt',
      cues: [
        { start_ms: 1000, end_ms: 3000, text: 'Hello' },
        { start_ms: 4000, end_ms: 6500, text: 'World' },
      ],
    });
  });

  it('reads an SRT file the same way', async () => {
    const { result } = await load(captionsFile('en.srt', SRT));
    expect(result.current.draft?.cues).toHaveLength(2);
    expect(result.current.draft?.cues[1]).toEqual({ start_ms: 4000, end_ms: 6500, text: 'World' });
  });

  it('says a file with no caption lines has none', async () => {
    const { result } = await load(captionsFile('empty.vtt', 'WEBVTT\n'));
    expect(result.current.draft).toBeNull();
    expect(result.current.error).toBe('No caption lines were found in this file.');
  });

  it('says why a file the rules refuse cannot be used', async () => {
    const { result } = await load(captionsFile('bad.srt', OVERLAPPING));
    expect(result.current.draft).toBeNull();
    expect(result.current.error).toBe('These captions cannot be used: Caption lines must not overlap.');
  });

  it('says a file the browser cannot read cannot be read, and logs why', async () => {
    const warn = vi.spyOn(LEARNING_PORTAL_LOGGER, 'warn').mockImplementation(() => undefined);
    const { result } = await load(captionsFile('locked.vtt', new Error('denied')));
    expect(result.current.draft).toBeNull();
    expect(result.current.error).toBe("We couldn't read this captions file.");
    expect(warn).toHaveBeenCalledWith('LearningUploads', 'captionsRead', { message: 'denied' });
    warn.mockRestore();
  });

  it('forgets an earlier problem when a good file is loaded, and clears on request', async () => {
    const { result } = await load(captionsFile('empty.vtt', 'WEBVTT\n'));
    expect(result.current.error).not.toBeNull();
    await act(async () => result.current.load(captionsFile('en.vtt', VTT)));
    expect(result.current.error).toBeNull();
    expect(result.current.draft).not.toBeNull();
    act(() => result.current.clear());
    expect(result.current.draft).toBeNull();
    expect(result.current.error).toBeNull();
  });
});

describe('the caption rules\' sentences', () => {
  it('are this console\'s own words, with the limits filled in', () => {
    const { t } = renderHook(() => useTranslation()).result.current;
    expect(captionMessages(t)).toEqual({
      startInvalid: 'A caption starts at a time that cannot be used.',
      endAfterStart: 'A caption must end after it starts.',
      textRequired: 'A caption line has no text.',
      textTooLong: 'A caption line can be at most 200 characters.',
      tooMany: 'At most 2000 caption lines.',
      outOfOrder: 'Caption lines must follow one another in time.',
      overlap: 'Caption lines must not overlap.',
    });
  });
});
