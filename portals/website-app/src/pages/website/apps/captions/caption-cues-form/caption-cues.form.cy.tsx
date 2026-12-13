import { describe, expect, it } from 'vitest';
import { NEW_CUE_MS, captionCuesFormSchema, nextCue, toCaptionCuesValues, toMs } from './caption-cues.types';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${Object.values(options.vars).join(' ')}` : key);
const schema = captionCuesFormSchema(t);

const refused = (cues: unknown[]) => {
  const result = schema.safeParse({ cues });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('captionCuesFormSchema (the shared subtitle rules over the editor)', () => {
  it('accepts lines in time order and trims their text', () => {
    expect(schema.parse({ cues: [{ start_ms: 0, end_ms: 1000, text: ' Hello ' }] })).toEqual({ cues: [{ start_ms: 0, end_ms: 1000, text: 'Hello' }] });
    expect(refused([])).toEqual([]);
  });

  it('names the wrong field of the wrong line', () => {
    expect(refused([{ start_ms: Number.NaN, end_ms: 1000, text: 'a' }])).toEqual(['cues.0.start_ms: websiteApp.apps.captions.startInvalid']);
    expect(refused([{ start_ms: 500, end_ms: 500, text: 'a' }])).toEqual(['cues.0.end_ms: websiteApp.apps.captions.endAfterStart']);
    expect(refused([{ start_ms: 0, end_ms: 500, text: '  ' }])).toEqual(['cues.0.text: websiteApp.apps.captions.textRequired']);
    expect(refused([{ start_ms: 0, end_ms: 500, text: 'a'.repeat(201) }])).toEqual(['cues.0.text: websiteApp.apps.captions.textTooLong 200']);
  });

  it('refuses lines out of order or on screen together', () => {
    const first = { start_ms: 1000, end_ms: 2000, text: 'a' };
    expect(refused([first, { start_ms: 500, end_ms: 900, text: 'b' }])).toEqual(['cues.1.start_ms: websiteApp.apps.captions.outOfOrder']);
    expect(refused([first, { start_ms: 1500, end_ms: 2500, text: 'b' }])).toEqual(['cues.1.start_ms: websiteApp.apps.captions.overlap']);
  });
});

describe('the editor helpers', () => {
  it('copies the stored lines without their cache fields', () => {
    const stored = [{ __typename: 'VideoCaptionCue', start_ms: 0, end_ms: 900, text: 'Hi' }];
    expect(toCaptionCuesValues(stored)).toEqual({ cues: [{ start_ms: 0, end_ms: 900, text: 'Hi' }] });
  });

  it('starts a new line after the latest end, ignoring a half-typed one', () => {
    expect(nextCue([])).toEqual({ start_ms: 0, end_ms: NEW_CUE_MS, text: '' });
    expect(nextCue([{ start_ms: 0, end_ms: 3000, text: 'a' }, { start_ms: 100, end_ms: Number.NaN, text: 'b' }])).toEqual({ start_ms: 3000, end_ms: 5000, text: '' });
  });

  it('reads an empty number field as missing', () => {
    expect(toMs(' ')).toBeNaN();
    expect(toMs('1500')).toBe(1500);
  });
});
