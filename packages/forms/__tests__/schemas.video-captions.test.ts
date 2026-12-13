import { describe, expect, it } from 'vitest';
import { CAPTION_CUE_MAX_CHARS, CAPTION_MAX_CUES } from '@duncit/utils';
import { captionCueMessages, makeCaptionCuesSchema } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const schema = makeCaptionCuesSchema(captionCueMessages(t));
const issuesOf = (cues: unknown) => {
  const result = schema.safeParse(cues);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};
const cue = (start_ms: number, end_ms: number, text = 'Hello') => ({ start_ms, end_ms, text });

describe('captionCueMessages', () => {
  it('reads every sentence from websiteApp.apps.captions, naming the limits', () => {
    expect(captionCueMessages(t)).toEqual({
      startInvalid: 'websiteApp.apps.captions.startInvalid',
      endAfterStart: 'websiteApp.apps.captions.endAfterStart',
      textRequired: 'websiteApp.apps.captions.textRequired',
      textTooLong: `websiteApp.apps.captions.textTooLong:{"max":${CAPTION_CUE_MAX_CHARS}}`,
      tooMany: `websiteApp.apps.captions.tooMany:{"max":${CAPTION_MAX_CUES}}`,
      outOfOrder: 'websiteApp.apps.captions.outOfOrder',
      overlap: 'websiteApp.apps.captions.overlap',
    });
  });
});

describe('makeCaptionCuesSchema', () => {
  it('accepts an empty track and back-to-back cues, trimming the text', () => {
    expect(issuesOf([])).toEqual([]);
    const result = schema.safeParse([cue(0, 1000, '  Hi  '), cue(1000, 2500, 'There')]);
    expect(result.success && result.data).toEqual([cue(0, 1000, 'Hi'), cue(1000, 2500, 'There')]);
  });

  it('refuses a negative or fractional start, or one that is not a number', () => {
    expect(issuesOf([cue(-1, 1000)])).toEqual(['0.start_ms:websiteApp.apps.captions.startInvalid']);
    expect(issuesOf([cue(1.5, 1000)])).toEqual(['0.start_ms:websiteApp.apps.captions.startInvalid']);
    expect(issuesOf([{ start_ms: '0', end_ms: 1000, text: 'a' }])).toEqual(['0.start_ms:websiteApp.apps.captions.startInvalid']);
  });

  it('refuses an end that is not after the start, or not a whole number', () => {
    expect(issuesOf([cue(1000, 1000)])).toEqual(['0.end_ms:websiteApp.apps.captions.endAfterStart']);
    expect(issuesOf([cue(1000, 500)])).toEqual(['0.end_ms:websiteApp.apps.captions.endAfterStart']);
    expect(issuesOf([cue(0, 10.5)])).toEqual(['0.end_ms:websiteApp.apps.captions.endAfterStart']);
    expect(issuesOf([{ start_ms: 0, text: 'a' }])).toEqual(['0.end_ms:websiteApp.apps.captions.endAfterStart']);
  });

  it('needs text, measured after trimming, up to the limit', () => {
    expect(issuesOf([cue(0, 1000, '   ')])).toEqual(['0.text:websiteApp.apps.captions.textRequired']);
    expect(issuesOf([{ start_ms: 0, end_ms: 1000 }])).toEqual(['0.text:websiteApp.apps.captions.textRequired']);
    expect(issuesOf([cue(0, 1000, ` ${'a'.repeat(CAPTION_CUE_MAX_CHARS)} `)])).toEqual([]);
    expect(issuesOf([cue(0, 1000, 'a'.repeat(CAPTION_CUE_MAX_CHARS + 1))])).toEqual([
      `0.text:websiteApp.apps.captions.textTooLong:{"max":${CAPTION_CUE_MAX_CHARS}}`,
    ]);
  });

  it('holds at most the cue limit', () => {
    const track = (count: number) => Array.from({ length: count }, (_, index) => cue(index * 10, index * 10 + 10));
    expect(issuesOf(track(CAPTION_MAX_CUES))).toEqual([]);
    expect(issuesOf(track(CAPTION_MAX_CUES + 1))).toEqual([`:websiteApp.apps.captions.tooMany:{"max":${CAPTION_MAX_CUES}}`]);
  });

  it('refuses cues out of start order, pointing at the later row', () => {
    expect(issuesOf([cue(5000, 6000), cue(1000, 2000)])).toEqual(['1.start_ms:websiteApp.apps.captions.outOfOrder']);
  });

  it('refuses two cues on screen at once', () => {
    expect(issuesOf([cue(0, 2000), cue(1500, 3000), cue(3000, 4000)])).toEqual(['1.start_ms:websiteApp.apps.captions.overlap']);
    expect(issuesOf([cue(0, 2000), cue(0, 1000)])).toEqual(['1.start_ms:websiteApp.apps.captions.overlap']);
  });

  it('refuses a value that is not a list', () => {
    expect(schema.safeParse('WEBVTT').success).toBe(false);
  });
});
