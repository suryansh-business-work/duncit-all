import { THREAD_CAP } from '../../learningAsk.constants';
import { appendTurn, scopeOf, type Turn } from '../../learningAsk.thread';
import { LearningAiThreadModel } from '../../learningAsk.thread.model';

/**
 * Saving a question with its answer when the database disagrees: the loser of
 * two first questions at once adds to the winner's chat, and any other failure
 * is the caller's to see.
 */

const USER = '65f400000000000000000001';
const TURN: Turn = {
  question: 'How do I add a lead?',
  answer: 'Press **Add Lead**.',
  sources: [{ tutorial_id: 'v1', title: 'Add a lead', portal: 'crm', start_sec: 12, snippet: 'press add', watched: true }],
  follow_ups: ['How do I edit it?'],
  used_watched_only: true,
};

const duplicateKey = () => Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });

afterEach(() => jest.restoreAllMocks());

describe('appendTurn', () => {
  it('pushes the question and its answer together, keeping only the newest messages', async () => {
    const saved = { _id: 'thread-1' };
    const update = jest.spyOn(LearningAiThreadModel, 'findOneAndUpdate').mockResolvedValueOnce(saved as never);

    expect(await appendTurn(USER, scopeOf('crm', null), TURN)).toBe(saved);

    expect(update).toHaveBeenCalledTimes(1);
    const [filter, change, options] = update.mock.calls[0] as unknown as [Record<string, unknown>, { $push: { messages: { $each: { role: string; content: string; created_at: Date }[]; $slice: number } }; $setOnInsert: unknown }, unknown];
    expect(String(filter.user_id)).toBe(USER);
    expect(filter.scope).toBe('portal:crm');
    expect(change.$setOnInsert).toEqual({ portal: 'crm', tutorial_id: null });
    expect(change.$push.messages.$slice).toBe(-THREAD_CAP);
    const [question, answer] = change.$push.messages.$each;
    expect([question.role, question.content]).toEqual(['user', TURN.question]);
    expect([answer.role, answer.content]).toEqual(['assistant', TURN.answer]);
    expect(answer.created_at.getTime()).toBeGreaterThan(question.created_at.getTime());
    expect(options).toEqual({ upsert: true, new: true });
  });

  it('adds to the winner’s chat when the unique index refuses the second first question', async () => {
    const winner = { _id: 'thread-1' };
    const update = jest.spyOn(LearningAiThreadModel, 'findOneAndUpdate').mockRejectedValueOnce(duplicateKey()).mockResolvedValueOnce(winner as never);

    expect(await appendTurn(USER, scopeOf(null, null), TURN)).toBe(winner);

    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[1][2]).toEqual({ new: true });
  });

  it('lets any other failure through, without trying again', async () => {
    const update = jest.spyOn(LearningAiThreadModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('connection lost'));
    await expect(appendTurn(USER, scopeOf(null, null), TURN)).rejects.toThrow('connection lost');
    expect(update).toHaveBeenCalledTimes(1);
  });
});
