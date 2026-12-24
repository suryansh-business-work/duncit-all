import { Types } from 'mongoose';
import { HISTORY_CHARS, HISTORY_TURNS } from '../../learningAsk.constants';
import { historyOf, pubMessage, pubThread, scopeOf, visibleMessages } from '../../learningAsk.thread';
import type { IAskMessage, IAskSource, ILearningAiThread } from '../../learningAsk.thread.model';

/** A person's conversation as they may see it, as the model remembers it, and as the screen receives it. */

const source = (portal: string): IAskSource => ({ tutorial_id: 'v1', title: 'Add a lead', portal, start_sec: 12, snippet: 'press add', watched: true });
const message = (role: 'user' | 'assistant', content: string, sources: IAskSource[] = []): IAskMessage => ({
  _id: new Types.ObjectId(),
  role,
  content,
  sources,
  follow_ups: [],
  used_watched_only: true,
  created_at: new Date('2026-12-24T10:00:00.000Z'),
});

describe('scopeOf', () => {
  it('names where a conversation lives: a video, else a portal, else all of the person’s videos', () => {
    expect(scopeOf('crm', 'abc')).toEqual({ key: 'tutorial:abc', portal: null, tutorialId: 'abc' });
    expect(scopeOf('crm', null)).toEqual({ key: 'portal:crm', portal: 'crm', tutorialId: null });
    expect(scopeOf(null, undefined)).toEqual({ key: 'all', portal: null, tutorialId: null });
    expect(scopeOf('', '')).toEqual({ key: 'all', portal: null, tutorialId: null });
  });
});

describe('visibleMessages', () => {
  const q1 = message('user', 'Question one');
  const a1 = message('assistant', 'Answer one', [source('crm')]);
  const q2 = message('user', 'Question two');
  const a2 = message('assistant', 'Answer two', [source('finance')]);

  it('shows a question with its answer', () => {
    expect(visibleMessages([q1, a1, q2, a2], ['crm', 'finance'])).toEqual([q1, a1, q2, a2]);
  });

  it('hides an answer built from a portal the person can no longer watch, with its question', () => {
    expect(visibleMessages([q1, a1, q2, a2], ['crm'])).toEqual([q1, a1]);
    expect(visibleMessages([q1, a1, q2, a2], [])).toEqual([]);
  });

  it('shows an answer that cites nothing, such as "the videos do not cover it"', () => {
    const none = message('assistant', 'The videos do not cover that');
    expect(visibleMessages([q1, none], ['crm'])).toEqual([q1, none]);
  });

  it('drops a question that was never answered and an answer with no question', () => {
    const orphan = message('assistant', 'Answer with no question', [source('crm')]);
    expect(visibleMessages([q1, a1, orphan, q2], ['crm', 'finance'])).toEqual([q1, a1]);
    expect(visibleMessages([q1, q2, a2], ['finance'])).toEqual([q2, a2]);
  });

  it('is empty for an empty conversation', () => {
    expect(visibleMessages([], ['crm'])).toEqual([]);
  });
});

describe('historyOf', () => {
  it('replays only the last few messages, each cut to a length that keeps the prompt small', () => {
    const messages = Array.from({ length: HISTORY_TURNS + 4 }, (_, index) => message(index % 2 === 0 ? 'user' : 'assistant', `m${index} ${'x'.repeat(HISTORY_CHARS + 100)}`));
    const history = historyOf(messages);
    expect(history).toHaveLength(HISTORY_TURNS);
    expect(history[0].content.startsWith('m4 ')).toBe(true);
    expect(history.every((turn) => turn.content.length === HISTORY_CHARS)).toBe(true);
    expect(history.map((turn) => turn.role)).toEqual(messages.slice(-HISTORY_TURNS).map((turn) => turn.role));
  });

  it('replays a short conversation as it is, and nothing for none', () => {
    expect(historyOf([message('user', 'hi there'), message('assistant', 'hello')])).toEqual([
      { role: 'user', content: 'hi there' },
      { role: 'assistant', content: 'hello' },
    ]);
    expect(historyOf([])).toEqual([]);
  });
});

describe('what the screen receives', () => {
  it('sends a message with its id, sources and time as text, and nothing else of the database’s', () => {
    const answer = message('assistant', 'Answer', [source('crm')]);
    expect(pubMessage(answer)).toEqual({
      id: String(answer._id),
      role: 'assistant',
      content: 'Answer',
      sources: [{ tutorial_id: 'v1', title: 'Add a lead', portal: 'crm', start_sec: 12, snippet: 'press add', watched: true }],
      follow_ups: [],
      used_watched_only: true,
      created_at: '2026-12-24T10:00:00.000Z',
    });
  });

  it('sends a thread with the messages it is given, not the ones it holds', () => {
    const held = message('user', 'held');
    const shown = message('user', 'shown');
    const thread = { _id: new Types.ObjectId(), portal: 'crm', tutorial_id: null, messages: [held] } as unknown as ILearningAiThread;
    expect(pubThread(thread, [shown])).toEqual({ thread_id: String(thread._id), portal: 'crm', tutorial_id: null, messages: [pubMessage(shown)] });
  });
});
