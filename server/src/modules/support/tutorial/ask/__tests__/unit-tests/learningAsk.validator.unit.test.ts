import type { GraphQLError } from 'graphql';
import { validate } from '@utils/validate';
import { QUESTION_MAX, QUESTION_MIN } from '../../learningAsk.constants';
import { learningAskClearSchema, learningAskInputSchema, learningAskThreadSchema } from '../../learningAsk.validator';

/** What Ask AI accepts before anything is read or paid for: the question's limits and the shape of every id. */

const ID = '65f400000000000000000001';

const problems = async (run: () => Promise<unknown>): Promise<string[]> => {
  try {
    await run();
  } catch (error) {
    const refusal = error as GraphQLError;
    expect(refusal.extensions.code).toBe('BAD_USER_INPUT');
    return refusal.extensions.errors as string[];
  }
  throw new Error('expected the input to be refused');
};

describe('learningAskInputSchema', () => {
  it('trims the question, lower-cases the portal and the language, and treats an empty field as not sent', async () => {
    const input = await validate(learningAskInputSchema, { question: '  How do I add a lead?  ', portal: ' CRM ', language: 'HI', tutorial_id: '', thread_id: ' ' });
    expect(input).toEqual({ question: 'How do I add a lead?', portal: 'crm', language: 'hi' });
  });

  it('takes the shortest and the longest question, and an id as the clients send it', async () => {
    expect((await validate(learningAskInputSchema, { question: 'x'.repeat(QUESTION_MIN) })).question).toHaveLength(QUESTION_MIN);
    expect((await validate(learningAskInputSchema, { question: 'x'.repeat(QUESTION_MAX) })).question).toHaveLength(QUESTION_MAX);
    expect(await validate(learningAskInputSchema, { question: 'abc', tutorial_id: ID, thread_id: ` ${ID} ` })).toEqual({ question: 'abc', tutorial_id: ID, thread_id: ID });
  });

  it('refuses a question that is too short, too long, blank or missing, in words for the person', async () => {
    expect(await problems(() => validate(learningAskInputSchema, { question: 'x'.repeat(QUESTION_MIN - 1) }))).toContain(`The question must be at least ${QUESTION_MIN} characters`);
    expect(await problems(() => validate(learningAskInputSchema, { question: 'x'.repeat(QUESTION_MAX + 1) }))).toContain(`The question must be at most ${QUESTION_MAX} characters`);
    expect(await problems(() => validate(learningAskInputSchema, { question: '    ' }))).toContain('Type your question');
    expect(await problems(() => validate(learningAskInputSchema, {}))).toContain('Type your question');
  });

  it('refuses a portal that is not a staff portal, a language that is not English or Hindi, and an id that is not an id', async () => {
    expect((await problems(() => validate(learningAskInputSchema, { question: 'abc', portal: 'mweb' }))).join(' ')).toContain('must be one of the following values');
    expect((await problems(() => validate(learningAskInputSchema, { question: 'abc', language: 'fr' }))).join(' ')).toContain('must be one of the following values');
    expect(await problems(() => validate(learningAskInputSchema, { question: 'abc', tutorial_id: 'not-an-id' }))).toContain('tutorial_id is not a valid id');
    expect(await problems(() => validate(learningAskInputSchema, { question: 'abc', thread_id: `${ID}0` }))).toContain('thread_id is not a valid id');
  });

  it('drops anything else a client sends, so it can claim no identity or role', async () => {
    const input = await validate(learningAskInputSchema, { question: 'abc', user_id: ID, roles: ['SUPER_ADMIN'], portals: ['finance'] });
    expect(input).toEqual({ question: 'abc' });
  });
});

describe('learningAskThreadSchema', () => {
  it('takes nothing, an id, or a context', async () => {
    expect(await validate(learningAskThreadSchema, {})).toEqual({});
    expect(await validate(learningAskThreadSchema, { thread_id: ID })).toEqual({ thread_id: ID });
    expect(await validate(learningAskThreadSchema, { portal: 'Finance', tutorial_id: ID })).toEqual({ portal: 'finance', tutorial_id: ID });
  });

  it('refuses a portal or an id that is not one', async () => {
    expect((await problems(() => validate(learningAskThreadSchema, { portal: 'mweb' }))).join(' ')).toContain('must be one of the following values');
    expect(await problems(() => validate(learningAskThreadSchema, { thread_id: 'x' }))).toContain('thread_id is not a valid id');
  });
});

describe('learningAskClearSchema', () => {
  it('needs the chat to clear, as an id', async () => {
    expect(await validate(learningAskClearSchema, { thread_id: ` ${ID} ` })).toEqual({ thread_id: ID });
    expect(await problems(() => validate(learningAskClearSchema, {}))).toContain('Say which chat to clear');
    expect(await problems(() => validate(learningAskClearSchema, { thread_id: 'abc' }))).toContain('thread_id is not a valid id');
  });
});
