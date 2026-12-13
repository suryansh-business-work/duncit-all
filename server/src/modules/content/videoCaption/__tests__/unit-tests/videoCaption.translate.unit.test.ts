const chat = jest.fn();
jest.mock('@services/openai/openai.client', () => ({ openaiChat: (...args: unknown[]) => chat(...args) }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({
  resolvePrompt: async (key: string, variables: Record<string, string> = {}) => ({
    content: `${key} ${variables.lines ?? ''}`,
    model: key.endsWith('.user') ? '' : 'gpt-test',
  }),
}));

import { VideoCaptionModel } from '../../videoCaption.model';
import { writeAutoTrack } from '../../videoCaption.store';
import { answerLines, segmentsToCues, translateCues, TRANSLATE_BATCH } from '../../videoCaption.translate';
import { CAPTION_MAX_CUES } from '../../videoCaption.validator';

const cue = (index: number) => ({ start_ms: index * 1000, end_ms: index * 1000 + 900, text: `line ${index}` });

describe('answerLines', () => {
  it('reads the lines of a JSON answer, tidied and cut to a cue', () => {
    expect(answerLines(JSON.stringify({ lines: [' a  b ', 'x'.repeat(250)] }))).toEqual(['a b', 'x'.repeat(200)]);
  });

  it('answers a blank for a line that is not text, and nothing for an answer of another shape', () => {
    expect(answerLines(JSON.stringify({ lines: ['ok', 7] }))).toEqual(['ok', '']);
    expect(answerLines(JSON.stringify({ lines: 'ok' }))).toEqual([]);
    expect(answerLines('null')).toEqual([]);
    expect(answerLines('not json')).toEqual([]);
  });
});

describe('segmentsToCues', () => {
  it('stops at the most cues a track holds', () => {
    const segments = Array.from({ length: CAPTION_MAX_CUES + 5 }, (_, index) => cue(index));
    expect(segmentsToCues(segments)).toHaveLength(CAPTION_MAX_CUES);
  });
});

describe('translateCues', () => {
  beforeEach(() => chat.mockReset());

  it('translates a long track in parts, one after the other, with the prompt’s own model', async () => {
    const cues = Array.from({ length: TRANSLATE_BATCH + 20 }, (_, index) => cue(index));
    chat.mockImplementation(async ({ messages }: { messages: { content: string }[] }) => {
      const sent: string[] = JSON.parse(messages[1].content.slice(messages[1].content.indexOf('[')));
      return { ok: true, content: JSON.stringify({ lines: sent.map((text) => `HI ${text}`) }) };
    });
    const result = await translateCues(cues, 'hi', 'u1', 'TUTORIAL:1');
    expect(chat).toHaveBeenCalledTimes(2);
    expect(chat.mock.calls[0][0]).toMatchObject({ model: 'gpt-test', user_id: 'u1' });
    expect(result).toEqual({ ok: true, cues: cues.map((one) => ({ ...one, text: `HI ${one.text}` })) });
  });

  it('stops at the first part that fails, spending nothing on the rest', async () => {
    const cues = Array.from({ length: TRANSLATE_BATCH + 1 }, (_, index) => cue(index));
    chat.mockResolvedValueOnce({ ok: true, content: JSON.stringify({ lines: ['', ...cues.slice(1, TRANSLATE_BATCH).map((one) => one.text)] }) });
    expect(await translateCues(cues, 'en', '', 'APP_PROMO:venue')).toEqual({ ok: false, message: 'The translation did not match the captions.' });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('asks nothing for an empty track', async () => {
    expect(await translateCues([], 'hi', 'u1', 'x')).toEqual({ ok: true, cues: [] });
    expect(chat).not.toHaveBeenCalled();
  });
});

describe('writeAutoTrack', () => {
  it('passes on a database failure that is not the guard against a person’s correction', async () => {
    jest.spyOn(VideoCaptionModel, 'updateOne').mockRejectedValueOnce(new Error('connection lost'));
    await expect(writeAutoTrack({ owner_kind: 'TUTORIAL', owner_id: 'a' }, 'en', 'https://x', { status: 'PENDING' })).rejects.toThrow('connection lost');
  });
});
