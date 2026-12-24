/**
 * Ask AI chats against a real database: one private chat per person and
 * context, replayed to the model a little at a time, rolled off at a cap, hidden
 * when the person loses the portal it was about, and deleted on request.
 */
jest.mock('@services/openai/openai.client', () => ({
  ...jest.requireActual('@services/openai/openai.client'),
  openaiChat: jest.fn(),
}));

import { openaiChat } from '@services/openai/openai.client';
import { makeContext } from '@test/harness';
import { HISTORY_TURNS, THREAD_CAP } from '../../learningAsk.constants';
import { forgetAskIndex } from '../../learningAsk.index';
import { learningAskResolvers } from '../../learningAsk.resolver';
import { appendTurn, scopeOf } from '../../learningAsk.thread';
import { LearningAiThreadModel } from '../../learningAsk.thread.model';
import { again, lesson, newId, promptOf, refusal, reply, sentTo } from './learningAsk.helpers';

const chat = openaiChat as jest.Mock;
const { Query, Mutation } = learningAskResolvers;
const ask = (ctx: ReturnType<typeof again>, input: Record<string, unknown>) => Mutation.askLearningAi({}, { input }, ctx);
const clear = (ctx: ReturnType<typeof again>, thread_id: unknown) => Mutation.clearLearningAiThread({}, { thread_id }, ctx);
const read = (ctx: ReturnType<typeof again>, args: Record<string, unknown> = {}) => Query.learningAiThread({}, args, ctx);

const ADD = 'Open the CRM and press the Add Lead button to add a lead.';
const Q = 'How do I add a lead?';

beforeEach(() => {
  chat.mockReset();
  chat.mockResolvedValue(reply({ answer: 'Press Add Lead.', covered: true, used: [1] }));
  forgetAskIndex();
});

async function library() {
  const add = await lesson({ title: 'Lesson Alpha' }, { en: [ADD] });
  const refund = await lesson({ title: 'Lesson Gamma', portal: 'finance', playlist: 'Refunds' }, { en: ['Refund approval needs two people. The vault code is ZEBRA-42.'] });
  return { add, refund };
}

const person = (...roles: string[]) => {
  const id = newId();
  return { id, ctx: again(id, ...(roles.length ? roles : ['CRM_MANAGER'])) };
};

describe('one chat for each context', () => {
  it('keeps a chat for all the person’s videos, one for a portal and one for a video, and adds to the right one', async () => {
    const { add } = await library();
    const { ctx } = person();
    const everything = await ask(ctx, { question: Q });
    const portal = await ask(ctx, { question: Q, portal: 'crm' });
    const video = await ask(ctx, { question: Q, tutorial_id: add.id });
    expect(new Set([everything.thread_id, portal.thread_id, video.thread_id]).size).toBe(3);

    const again1 = await ask(ctx, { question: 'And how do I add a second lead?' });
    expect(again1.thread_id).toBe(everything.thread_id);

    const threads = await LearningAiThreadModel.find().lean();
    expect(threads.map((thread) => thread.scope).sort((a, b) => a.localeCompare(b))).toEqual(['all', 'portal:crm', `tutorial:${add.id}`].sort((a, b) => a.localeCompare(b)));
    expect(threads.find((thread) => thread.scope === 'all')?.messages).toHaveLength(4);
    expect(threads.find((thread) => thread.scope === 'portal:crm')).toMatchObject({ portal: 'crm', tutorial_id: null });
    expect(threads.find((thread) => thread.scope === `tutorial:${add.id}`)).toMatchObject({ portal: null, tutorial_id: add.id });
  });

  it('adds to a chat named by its id, as long as it is the chat of that context', async () => {
    await library();
    const { ctx } = person();
    const first = await ask(ctx, { question: Q });
    const second = await ask(ctx, { question: 'Another question about leads', thread_id: first.thread_id });
    expect(second.thread_id).toBe(first.thread_id);
    expect((await read(ctx, { thread_id: first.thread_id }))?.messages).toHaveLength(4);

    const wrongContext = await refusal(() => ask(ctx, { question: Q, portal: 'crm', thread_id: first.thread_id }));
    expect(wrongContext.extensions.code).toBe('NOT_FOUND');
  });

  it('reads a chat by its context or its id, and gives nothing for a context with no chat yet', async () => {
    const { add } = await library();
    const { ctx } = person();
    expect(await read(ctx)).toBeNull();
    expect(await read(ctx, { portal: 'crm' })).toBeNull();
    const first = await ask(ctx, { question: Q, portal: 'crm' });
    await ask(ctx, { question: Q, tutorial_id: add.id });
    expect((await read(ctx, { portal: 'crm' }))?.thread_id).toBe(first.thread_id);
    expect((await read(ctx, { thread_id: first.thread_id }))).toMatchObject({ portal: 'crm', tutorial_id: null });
    expect((await read(ctx, { tutorial_id: add.id }))).toMatchObject({ portal: null, tutorial_id: add.id });
    expect(await read(ctx)).toBeNull();
  });

  it('refuses to read the chat of a portal the person may not watch, or a video they may not see', async () => {
    const { refund } = await library();
    const { ctx } = person();
    expect((await refusal(() => read(ctx, { portal: 'finance' }))).extensions.code).toBe('FORBIDDEN');
    expect((await refusal(() => read(ctx, { tutorial_id: refund.id }))).extensions.code).toBe('NOT_FOUND');
    expect((await refusal(() => read(ctx, { thread_id: 'not-an-id' }))).extensions.code).toBe('BAD_USER_INPUT');
  });
});

describe('what the model remembers', () => {
  it('is the last few messages of the chat, each as it was said, then the new question', async () => {
    await library();
    const { ctx } = person();
    let number = 0;
    chat.mockImplementation(async () => reply({ answer: `Answer ${++number}`, covered: true, used: [1] }));
    for (let turn = 1; turn <= 7; turn += 1) await ask(ctx, { question: `${Q} ${turn}` });

    const { messages } = sentTo(chat, 6);
    expect(messages).toHaveLength(1 + HISTORY_TURNS + 1);
    expect(messages[1]).toEqual({ role: 'user', content: `${Q} 2` });
    expect(messages[2]).toEqual({ role: 'assistant', content: 'Answer 2' });
    expect(messages[messages.length - 1]).toEqual({ role: 'user', content: `${Q} 7` });
    expect(sentTo(chat, 0).messages).toHaveLength(2);
  });
});

describe('the cap', () => {
  const turn = (index: number) => ({ question: `Question ${index}`, answer: `Answer ${index}`, sources: [], follow_ups: [], used_watched_only: true });

  it('keeps the newest messages and lets the oldest roll off', async () => {
    const { id } = person();
    const scope = scopeOf(null, null);
    for (let index = 1; index <= THREAD_CAP / 2 + 1; index += 1) await appendTurn(id, scope, turn(index));
    const [thread] = await LearningAiThreadModel.find().lean();
    expect(thread.messages).toHaveLength(THREAD_CAP);
    expect(thread.messages[0].content).toBe('Question 2');
    expect(thread.messages[THREAD_CAP - 1].content).toBe(`Answer ${THREAD_CAP / 2 + 1}`);
  });

  it('holds when a question is asked of a full chat', async () => {
    await library();
    const { id, ctx } = person();
    for (let index = 1; index <= THREAD_CAP / 2; index += 1) await appendTurn(id, scopeOf(null, null), turn(index));
    await ask(ctx, { question: Q });
    const [thread] = await LearningAiThreadModel.find().lean();
    expect(thread.messages).toHaveLength(THREAD_CAP);
    expect(thread.messages[0].content).toBe('Question 2');
    expect(thread.messages[THREAD_CAP - 2].content).toBe(Q);
    expect(thread.messages[THREAD_CAP - 1].content).toBe('Press Add Lead.');
  });

  it('adds both first questions of a person who asks twice at once to one chat', async () => {
    await library();
    const { ctx } = person();
    const [one, two] = await Promise.all([ask(ctx, { question: Q }), ask(ctx, { question: 'And how do I add a note?' })]);
    expect(one.thread_id).toBe(two.thread_id);
    const threads = await LearningAiThreadModel.find().lean();
    expect(threads).toHaveLength(1);
    expect(threads[0].messages).toHaveLength(4);
  });
});

describe('when the person loses a portal', () => {
  it('hides the answers built from it, with their questions, from the screen and from the model', async () => {
    await library();
    const id = newId();
    const both = again(id, 'CRM_MANAGER', 'FINANCE_MANAGER');
    const crmOnly = again(id, 'CRM_MANAGER');
    await ask(both, { question: 'refund approval vault code' });
    await ask(both, { question: Q });
    expect((await read(both))?.messages).toHaveLength(4);

    expect((await read(crmOnly))?.messages.map((message) => message.content)).toEqual([Q, 'Press Add Lead.']);
    await ask(crmOnly, { question: 'And what about a second lead?' });
    const { messages } = sentTo(chat, 2);
    expect(messages.map((message) => message.content)).not.toContain('refund approval vault code');
    expect(messages).toHaveLength(1 + 2 + 1);
    expect(promptOf(chat, 2)).not.toContain('ZEBRA-42');
  });

  it('gives nothing for a chat about a portal they can no longer watch', async () => {
    await library();
    const id = newId();
    const both = again(id, 'CRM_MANAGER', 'FINANCE_MANAGER');
    const crmOnly = again(id, 'CRM_MANAGER');
    const finance = await ask(both, { question: 'refund approval vault code', portal: 'finance' });
    expect((await read(both, { thread_id: finance.thread_id }))?.messages).toHaveLength(2);
    expect(await read(crmOnly, { thread_id: finance.thread_id })).toBeNull();
    expect((await refusal(() => read(crmOnly, { portal: 'finance' }))).extensions.code).toBe('FORBIDDEN');
  });
});

describe('whose chat it is', () => {
  it('is never shown, added to or deleted by anyone else', async () => {
    await library();
    const mine = person();
    const theirs = person();
    const chatOfMine = await ask(mine.ctx, { question: Q });

    expect(await read(theirs.ctx, { thread_id: chatOfMine.thread_id })).toBeNull();
    expect((await refusal(() => ask(theirs.ctx, { question: Q, thread_id: chatOfMine.thread_id }))).extensions.code).toBe('NOT_FOUND');
    expect(await clear(theirs.ctx, chatOfMine.thread_id)).toBe(false);

    const [stored] = await LearningAiThreadModel.find().lean();
    expect(String(stored._id)).toBe(chatOfMine.thread_id);
    expect(stored.messages).toHaveLength(2);
  });
});

describe('clearing a chat', () => {
  it('deletes the person’s own chat, once, and the next question starts a new one', async () => {
    await library();
    const { ctx } = person();
    const first = await ask(ctx, { question: Q });
    expect(await clear(ctx, first.thread_id)).toBe(true);
    expect(await LearningAiThreadModel.countDocuments()).toBe(0);
    expect(await read(ctx)).toBeNull();
    expect(await clear(ctx, first.thread_id)).toBe(false);

    const second = await ask(ctx, { question: Q });
    expect(second.thread_id).not.toBe(first.thread_id);
    expect((await read(ctx))?.messages).toHaveLength(2);
  });

  it('refuses a missing or malformed chat id', async () => {
    const { ctx } = person();
    expect((await refusal(() => clear(ctx, undefined))).extensions.code).toBe('BAD_USER_INPUT');
    expect((await refusal(() => clear(ctx, 'abc'))).extensions.code).toBe('BAD_USER_INPUT');
  });
});

describe('a session that names nobody', () => {
  it('asks the person to sign in again, on every operation', async () => {
    await library();
    const broken = makeContext({ id: 'not-an-id', roles: ['CRM_MANAGER'] });
    expect((await refusal(() => ask(broken, { question: Q }))).extensions.code).toBe('UNAUTHENTICATED');
    expect((await refusal(() => read(broken))).extensions.code).toBe('UNAUTHENTICATED');
    expect((await refusal(() => clear(broken, '65f400000000000000000001'))).extensions.code).toBe('UNAUTHENTICATED');
    expect(chat).not.toHaveBeenCalled();
  });
});
