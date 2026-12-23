/**
 * The AI writer of warm-up mail: what it asks the model for, how it reads the
 * answer, and that a refused or broken answer becomes a reason, never a throw.
 */
import { openaiChat } from '@services/openai/openai.client';
import { composeNewMail, composeReply, parseComposed } from '../../warmup.compose';

jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
// The AI Library row is read by resolvePrompt; here it answers with the catalogue default, filled in.
jest.mock('@modules/ai/prompt/prompt.service', () => {
  const { CODE_PROMPT_BY_KEY } = jest.requireActual('@modules/ai/prompt/catalog');
  const { renderPrompt } = jest.requireActual('@modules/ai/prompt/prompt.render');
  return {
    resolvePrompt: jest.fn(async (key: string, vars: Record<string, string> = {}) => ({ content: renderPrompt(CODE_PROMPT_BY_KEY.get(key).content, vars), model: 'gpt-library' })),
  };
});

const chat = openaiChat as jest.Mock;

beforeEach(() => chat.mockReset());

describe('parseComposed', () => {
  it('keeps a subject and body, trimmed, with line breaks taken out of the subject', () => {
    expect(parseComposed(JSON.stringify({ subject: ' Lunch\non Friday ', body: ' See you there.\nRavi ' }))).toEqual({
      ok: true,
      subject: 'Lunch on Friday',
      body: 'See you there.\nRavi',
    });
  });

  it('cuts an over-long subject and body to their limits', () => {
    const out = parseComposed(JSON.stringify({ subject: 's'.repeat(300), body: 'b'.repeat(3000) }));
    expect(out).toEqual({ ok: true, subject: 's'.repeat(120), body: 'b'.repeat(1500) });
  });

  it('refuses an answer that is not JSON', () => {
    expect(parseComposed('not json')).toEqual({ ok: false, reason: 'The AI answer was not valid JSON.' });
  });

  it('refuses an answer without a usable subject or body', () => {
    const refused = { ok: false, reason: 'The AI answer had no subject or body.' };
    expect(parseComposed('')).toEqual(refused);
    expect(parseComposed('null')).toEqual(refused);
    expect(parseComposed(JSON.stringify({ subject: 'Hi', body: '   ' }))).toEqual(refused);
    expect(parseComposed(JSON.stringify({ subject: 3, body: 'x' }))).toEqual(refused);
  });
});

describe('composeNewMail', () => {
  it('asks the compose task for JSON, in the chosen language, between the two first names', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ subject: 'Hello', body: 'Quick hello.' }) });
    await expect(composeNewMail('ravi.k@duncit.test', 'asha@duncit.test', 'hinglish')).resolves.toEqual({ ok: true, subject: 'Hello', body: 'Quick hello.' });
    const req = chat.mock.calls[0][0];
    expect(req).toMatchObject({ task: 'communications.warmup_compose', json: true, model: 'gpt-library', detail: 'ravi.k@duncit.test -> asha@duncit.test' });
    expect(req.messages[0].content).toContain('Never include links');
    expect(req.messages[1].content).toContain('Hinglish');
    expect(req.messages[1].content).toContain('from Ravi to Asha');
  });

  it('falls back to "a colleague" when an address has no name before a separator', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ subject: 'Hello', body: 'Hi.' }) });
    await composeNewMail('@duncit.test', '.x@duncit.test', 'en');
    expect(chat.mock.calls[0][0].messages[1].content).toContain('from a colleague to a colleague');
  });

  it('passes on the reason when the AI call is refused', async () => {
    chat.mockResolvedValue({ ok: false, code: 'DISABLED', message: 'This AI feature is switched off in the AI portal (AI Features).' });
    await expect(composeNewMail('a@duncit.test', 'b@duncit.test', 'en')).resolves.toEqual({
      ok: false,
      reason: 'This AI feature is switched off in the AI portal (AI Features).',
    });
  });
});

describe('composeReply', () => {
  it('asks the reply task with the original subject and body, in Hindi when chosen', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ subject: 'Re: Plan', body: 'Sounds good.' }) });
    await expect(composeReply('asha@duncit.test', { subject: 'Plan', body: 'Shall we meet?' }, 'hi')).resolves.toMatchObject({ ok: true, body: 'Sounds good.' });
    const req = chat.mock.calls[0][0];
    expect(req).toMatchObject({ task: 'communications.warmup_reply', model: 'gpt-library', detail: 'reply by asha@duncit.test' });
    expect(req.messages[0].content).toContain('Never include links');
    expect(req.messages[1].content).toContain('Devanagari');
    expect(req.messages[1].content).toContain('You are Asha');
    expect(req.messages[1].content).toContain('Subject: Plan');
    expect(req.messages[1].content).toContain('Email: Shall we meet?');
  });

  it('calls the replier "a colleague" when the address gives no name', async () => {
    chat.mockResolvedValue({ ok: true, content: JSON.stringify({ subject: 'Re', body: 'Ok.' }) });
    await composeReply('@duncit.test', { subject: 'S', body: 'B' }, 'en');
    expect(chat.mock.calls[0][0].messages[1].content).toContain('You are a colleague');
  });
});
