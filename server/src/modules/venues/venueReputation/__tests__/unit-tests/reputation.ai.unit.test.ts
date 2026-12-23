/**
 * The three AI helps: each sends the AI Library's prompt for its task (the
 * catalogue default here, with no database), fences the customer's words,
 * and a reply draft that breaks the reply rules is refused, never shown.
 */
import { openaiChat } from '@services/openai/openai.client';
import { draftReply, insightHash, refuseUnsafe, suggestImprovements, suggestResolution } from '../../reputation.ai';

jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));

const chat = openaiChat as jest.MockedFunction<typeof openaiChat>;
const answers = (content: string) => chat.mockResolvedValue({ ok: true, content, model: 'gpt-test', usage: {} as never });

/** The system and user turns of the last AI call, and the call itself. */
const lastCall = () => {
  const request = chat.mock.calls.at(-1)?.[0];
  if (!request) throw new Error('no AI call was made');
  return { request, system: request.messages[0].content as string, user: request.messages[1].content as string };
};

const draft = { venueName: 'Brew Lab', reviewText: 'Great coffee, slow service', rating: 4, style: 'FRIENDLY' as const, brandVoice: '', userId: 'u1' };

beforeEach(() => chat.mockReset());

describe('draftReply', () => {
  it('drafts in the review’s language and tone, under the Venue Studio reply task, with the review fenced as data', async () => {
    answers('  Thank you for the kind words! The team will look into the wait.  ');
    const result = await draftReply({ ...draft, brandVoice: 'warm and witty' });
    expect(result).toEqual({ text: 'Thank you for the kind words! The team will look into the wait.', language: 'en' });
    const { request, system, user } = lastCall();
    expect(request).toMatchObject({ task: 'venue_reputation.reply', model: '', temperature: 0.4, max_tokens: 400, user_id: 'u1' });
    expect(system).toContain('Reply to a 4-star review of "Brew Lab" in English. Tone: friendly and personal. The venue describes its voice as: warm and witty.');
    expect(system).toContain('Never promise a refund');
    expect(system).not.toMatch(/\{\{\w+\}\}/);
    expect(user).toBe('<review>\nGreat coffee, slow service\n</review>');
  });

  it.each([
    ['खाना बहुत अच्छा था', 'hi', 'Hindi in Devanagari script'],
    ['bahut accha khana tha', 'hinglish', 'Hinglish (Hindi in Roman script mixed with English)'],
  ] as const)('answers %s in %s', async (reviewText, language, words) => {
    answers('Shukriya!');
    expect((await draftReply({ ...draft, reviewText })).language).toBe(language);
    expect(lastCall().system).toContain(`in ${words}.`);
  });

  it('leaves the brand voice out when the venue has none, and says a rating came without words', async () => {
    answers('Thanks for the stars.');
    await draftReply({ ...draft, reviewText: '', style: 'CONCISE' });
    const { system, user } = lastCall();
    expect(system).toContain('Tone: short: two sentences at most. Thank them');
    expect(system).not.toContain('describes its voice');
    expect(user).toContain('(no comment, rating only)');
  });

  it('keeps a long brand voice to 300 characters and a long draft to 4000', async () => {
    answers('y'.repeat(4500));
    const result = await draftReply({ ...draft, style: 'PROFESSIONAL', brandVoice: 'v'.repeat(400) });
    expect(result.text).toHaveLength(4000);
    expect(lastCall().system).toContain(`as: ${'v'.repeat(300)}.`);
    expect(lastCall().system).toContain('Tone: professional and warm.');
  });

  it('refuses a draft that promises money or asks to change the review, naming what is wrong', async () => {
    answers('Sorry! We will refund you, please update your review.');
    await expect(draftReply(draft)).rejects.toMatchObject({
      message: 'A reply cannot contain a promise of money or free items, a request to change the review',
      extensions: { code: 'BAD_USER_INPUT', issues: ['COMPENSATION_PROMISE', 'PRESSURE_TO_CHANGE_REVIEW'] },
    });
  });

  it('passes an AI failure on as the AI error the screens know', async () => {
    chat.mockResolvedValue({ ok: false, code: 'DISABLED', status: 0, message: 'off', model: '' });
    await expect(draftReply(draft)).rejects.toMatchObject({ extensions: { code: 'AI_FEATURE_DISABLED' } });
  });
});

describe('suggestResolution', () => {
  it('asks for staff steps on the complaint, with its comment and category ratings fenced as data', async () => {
    answers(' 1. Call the guest back \n');
    const text = await suggestResolution({ venueName: 'Brew Lab', overall: 2, comment: 'Cold food', categories: 'SERVICE 1/5', userId: 'u2' });
    expect(text).toBe('1. Call the guest back');
    const { request, system, user } = lastCall();
    expect(request).toMatchObject({ task: 'venue_reputation.resolution', max_tokens: 400, user_id: 'u2' });
    expect(system).toContain('You help the staff of "Brew Lab" handle a 2-star complaint');
    expect(user).toBe('<review>\nCold food\nCategory ratings: SERVICE 1/5\n</review>');
  });
});

describe('suggestImprovements', () => {
  it('asks for at most five ideas from the feedback lines, with a larger answer budget', async () => {
    answers('Serve faster');
    expect(await suggestImprovements('Brew Lab', ['2/5 slow', '5/5 coffee'])).toBe('Serve faster');
    const { request, system, user } = lastCall();
    expect(request).toMatchObject({ task: 'venue_reputation.improvements', max_tokens: 500, user_id: undefined });
    expect(system).toContain('You advise the owner of "Brew Lab"');
    expect(user).toBe('<review>\n2/5 slow\n5/5 coffee\n</review>');
  });
});

describe('insightHash and refuseUnsafe', () => {
  it('hashes the same feedback to the same key and different feedback to another', () => {
    expect(insightHash(['a', 'b'])).toBe(insightHash(['a', 'b']));
    expect(insightHash(['a', 'b'])).not.toBe(insightHash(['a b']));
    expect(insightHash([])).toMatch(/^[a-f0-9]{64}$/);
  });

  it('names a personal detail in words', () => {
    expect(() => refuseUnsafe(['PERSONAL_DETAIL'])).toThrow('A reply cannot contain personal details');
  });
});
