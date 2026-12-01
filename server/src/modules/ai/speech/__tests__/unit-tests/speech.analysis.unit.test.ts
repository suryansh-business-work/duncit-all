/** Reading a conversation: what the model is shown, what is kept when it fails, and a person's verdict over it. */
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));
jest.mock('@utils/app-time', () => ({ appFormat: () => 'Tuesday', getAppTimeZone: () => 'Asia/Kolkata' }));
jest.mock('../../settings/speechSettings.service', () => ({ speechSettingsService: { get: jest.fn() } }));
jest.mock('../../analysis/analysis.model', () => ({
  ...jest.requireActual('../../analysis/analysis.model'),
  AnalysisModel: { findOneAndUpdate: jest.fn(), exists: jest.fn(), findOne: jest.fn(), findByIdAndUpdate: jest.fn() },
}));

import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { speechSettingsService } from '../../settings/speechSettings.service';
import { AnalysisModel } from '../../analysis/analysis.model';
import { analyzeTranscript, reviewAnalysis } from '../../analysis/speech.analysis';
import type { LeanTranscript } from '../../transcript/transcript.model';

const prompt = resolvePrompt as jest.Mock;
const chat = openaiChat as jest.Mock;
const save = AnalysisModel.findOneAndUpdate as jest.Mock;
const exists = AnalysisModel.exists as jest.Mock;
const find = AnalysisModel.findOne as jest.Mock;
const update = AnalysisModel.findByIdAndUpdate as jest.Mock;
const CRITERION = { key: 'clarity', label: 'Clarity', weight: 1, guidance: 'Was it clear?', needs_speakers: false };
const line = (text: string, speaker: string | null = null, start_ms = 0, end_ms = 1500) => ({ text, speaker, start_ms, end_ms, confidence: 0.9, words: [] });
const transcript = (over: object = {}) =>
  ({ _id: 't1', job_id: 'j1', revision: 2, integration: 'crm_device_call', text: 'plain words', timed: true, duration_ms: 1000, speaker_names: {}, segments: [line('Namaste')], ...over }) as unknown as LeanTranscript;
const ANSWER = JSON.stringify({ summary: 'A booking call.', criteria: [{ key: 'clarity', score: 80, reason: 'Clear.' }] });
const shown = () => prompt.mock.calls[0][1] as Record<string, string>;
const saved = () => save.mock.calls.at(-1)?.[1].$set as Record<string, unknown>;

beforeEach(() => {
  jest.resetAllMocks();
  (speechSettingsService.get as jest.Mock).mockResolvedValue({ criteria: [CRITERION] });
  prompt.mockResolvedValue({ model: 'm', content: 'read this' });
  chat.mockResolvedValue({ ok: true, content: ANSWER, model: 'm-1' });
  save.mockImplementation((_where, set) => ({ lean: async () => ({ _id: 'a1', ...set.$set }) }));
  exists.mockResolvedValue(null);
});

const analyze = (over: object = {}, requestedBy = 'u1') => analyzeTranscript(transcript(over), { requestedBy });

describe('what the model is shown', () => {
  it('says when each line was said and who by, under the name they were given', async () => {
    await analyze({ speaker_names: { S1: 'Asha' }, segments: [line('Namaste', 'S1'), line('Hello', 'S2', 1600, 2000)] });
    expect(shown().transcript).toBe('[0.0s] Asha: Namaste\n[1.6s] S2: Hello');
    expect(shown().speakers).toContain('starts with who said it');
    expect(shown().criteria).toBe('- "clarity" (Clarity): Was it clear?');
  });

  it('never puts a time or a person to lines that have none', async () => {
    await analyze({ timed: false });
    expect(shown().transcript).toBe('Namaste');
    expect(shown().speakers).toContain('NOT known');
  });

  it('is the whole text when there are no lines, and the ends of a very long one', async () => {
    await analyze({ segments: [] });
    expect(shown().transcript).toBe('plain words');
    prompt.mockClear();
    await analyze({ timed: false, segments: [line(`START${'x'.repeat(60_000)}END`)] });
    expect(shown().transcript.length).toBeLessThanOrEqual(48_000);
    expect(shown().transcript).toMatch(/^START[\s\S]*left out[\s\S]*END$/);
  });

  it('is billed to whoever asked, or to nobody', async () => {
    await analyze();
    expect(chat).toHaveBeenLastCalledWith(expect.objectContaining({ user_id: 'u1', detail: 'crm_device_call' }));
    await analyze({}, '');
    expect(chat).toHaveBeenLastCalledWith(expect.objectContaining({ user_id: undefined }));
  });
});

describe('what is kept', () => {
  it('is the reading with its score, and the revision it was read from', async () => {
    expect(await analyze()).toMatchObject({ status: 'READY', summary: 'A booking call.', model: 'm-1', error: '', transcript_revision: 2, reviewed_by: '' });
  });

  it.each([
    ['its own reason', { ok: false, message: 'Budget used up.' }, 'Budget used up.'],
    ['a plain one when it gave none', { ok: false, message: '' }, 'The analysis could not be generated.'],
    ['that the answer could not be read', { ok: true, content: 'not json', model: 'm' }, 'The AI answer could not be read. Try again.'],
  ])('of a failure is what was measured and %s', async (_case, answer, message) => {
    chat.mockResolvedValue(answer);
    await expect(analyze()).rejects.toThrow(message);
    expect(saved()).toMatchObject({ status: 'FAILED', error: message, metrics: expect.objectContaining({ words: 1 }) });
  });

  it('of a failure that is not an error is said in words', async () => {
    chat.mockImplementation(() => Promise.reject('odd'));
    await expect(analyze()).rejects.toBe('odd');
    expect(saved()).toMatchObject({ error: 'The analysis could not be generated.' });
  });

  it('is the reading that worked before, when this one did not', async () => {
    chat.mockResolvedValue({ ok: false, message: 'down' });
    exists.mockResolvedValue({ _id: 'a1' });
    await expect(analyze()).rejects.toThrow('down');
    expect(save).not.toHaveBeenCalled();
  });

  it('is said not to be saved when it was not', async () => {
    save.mockReturnValue({ lean: async () => null });
    exists.mockResolvedValue({ _id: 'a1' });
    await expect(analyze()).rejects.toThrow('The analysis could not be saved.');
  });
});

describe('a person’s verdict', () => {
  const criterion = (key: string) => ({ key, label: key, weight: 1, score: 50, reason: '', unavailable: '', override: null, override_note: '' });
  const ready = (over: object | null = {}) => find.mockReturnValue({ lean: () => ({ exec: async () => (over ? { _id: 'a1', status: 'READY', criteria: [criterion('clarity'), criterion('tone')], ...over } : null) }) });
  const verdict = { note: 'Listened to it.', overrides: [{ key: 'clarity', score: 90, note: 'Very clear.' }] };

  beforeEach(() => update.mockImplementation((_id, set) => ({ lean: async () => ({ _id: 'a1', ...set.$set }) })));

  it('replaces the score it names, keeps the others, and says who gave it', async () => {
    ready();
    expect(await reviewAnalysis('t1', verdict, 'u1')).toMatchObject({
      criteria: [{ key: 'clarity', score: 50, override: 90, override_note: 'Very clear.' }, { key: 'tone', override: null }],
      reviewed_by: 'u1',
      review_note: 'Listened to it.',
      reviewed_at: expect.any(Date),
    });
  });

  it.each([
    ['there is no analysis', null],
    ['it failed', { status: 'FAILED' }],
  ])('is refused when %s', async (_case, over) => {
    ready(over);
    await expect(reviewAnalysis('t1', verdict, 'u1')).rejects.toThrow('There is no analysis to review yet.');
    expect(update).not.toHaveBeenCalled();
  });

  it('is refused for a criterion that is not there, or a score out of range', async () => {
    ready();
    await expect(reviewAnalysis('t1', { overrides: [{ key: 'nope', score: 1 }] }, 'u1')).rejects.toThrow('Unknown criteria: nope');
    await expect(reviewAnalysis('t1', { overrides: [{ key: 'clarity', score: 101 }] }, 'u1')).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });

  it('answers with what there was when the analysis went away meanwhile', async () => {
    ready();
    update.mockReturnValue({ lean: async () => null });
    expect(await reviewAnalysis('t1', verdict, 'u1')).toMatchObject({ _id: 'a1', status: 'READY' });
  });
});
