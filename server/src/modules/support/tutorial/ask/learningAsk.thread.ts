import { Types } from 'mongoose';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { notFound } from '../tutorial.mappers';
import { HISTORY_CHARS, HISTORY_TURNS, THREAD_CAP } from './learningAsk.constants';
import { LearningAiThreadModel, type IAskMessage, type IAskSource, type ILearningAiThread } from './learningAsk.thread.model';

/** A person's conversations with Ask AI: finding one, adding a question and its answer, showing it and clearing it. */

/** Where a conversation lives. */
export interface AskScope {
  key: string;
  portal: string | null;
  tutorialId: string | null;
}

export const scopeOf = (portal: string | null | undefined, tutorialId: string | null | undefined): AskScope => {
  if (tutorialId) return { key: `tutorial:${tutorialId}`, portal: null, tutorialId };
  if (portal) return { key: `portal:${portal}`, portal, tutorialId: null };
  return { key: 'all', portal: null, tutorialId: null };
};

/** The person's thread in this scope, if they have one. */
export const findThread = (userId: string, scope: AskScope): Promise<ILearningAiThread | null> =>
  LearningAiThreadModel.findOne({ user_id: new Types.ObjectId(userId), scope: scope.key });

/** One of the person's own threads by id. Someone else's is `null` too: it never says whose it is. */
export const findOwnedThread = (userId: string, threadId: string): Promise<ILearningAiThread | null> =>
  LearningAiThreadModel.findOne({ _id: new Types.ObjectId(threadId), user_id: new Types.ObjectId(userId) });

/** The thread a question is added to when the caller named one: it must be theirs and in this scope. */
export async function requireThread(userId: string, scope: AskScope, threadId: string): Promise<ILearningAiThread> {
  const thread = await findOwnedThread(userId, threadId);
  if (!thread || thread.scope !== scope.key) throw notFound('Chat');
  return thread;
}

/**
 * The messages the person may still see. A question and its answer go together,
 * and an answer built from a portal whose videos the person can no longer watch
 * (their role changed) hides with its question, even from the model's memory.
 */
export function visibleMessages(messages: readonly IAskMessage[], allowedPortals: readonly string[]): IAskMessage[] {
  const visible: IAskMessage[] = [];
  let question: IAskMessage | null = null;
  for (const message of messages) {
    if (message.role === 'user') {
      question = message;
      continue;
    }
    if (question && message.sources.every((source) => allowedPortals.includes(source.portal))) visible.push(question, message);
    question = null;
  }
  return visible;
}

/** The last few messages as the model reads them: each cut to a length that keeps the prompt small. */
export function historyOf(messages: readonly IAskMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  return messages.slice(-HISTORY_TURNS).map((message) => ({ role: message.role, content: message.content.slice(0, HISTORY_CHARS) }));
}

const pubSource = (source: IAskSource) => ({
  tutorial_id: source.tutorial_id,
  title: source.title,
  portal: source.portal,
  start_sec: source.start_sec,
  snippet: source.snippet,
  watched: source.watched,
});

export const pubMessage = (message: IAskMessage) => ({
  id: String(message._id),
  role: message.role,
  content: message.content,
  sources: message.sources.map(pubSource),
  follow_ups: message.follow_ups,
  used_watched_only: message.used_watched_only,
  created_at: message.created_at.toISOString(),
});

export const pubThread = (thread: ILearningAiThread, messages: readonly IAskMessage[]) => ({
  thread_id: String(thread._id),
  portal: thread.portal,
  tutorial_id: thread.tutorial_id,
  messages: messages.map(pubMessage),
});

export interface Turn {
  question: string;
  answer: string;
  sources: IAskSource[];
  follow_ups: string[];
  used_watched_only: boolean;
}

const turnMessages = ({ question, answer, sources, follow_ups, used_watched_only }: Turn): Omit<IAskMessage, '_id'>[] => {
  const now = new Date();
  return [
    { role: 'user', content: question, sources: [], follow_ups: [], used_watched_only: true, created_at: now },
    { role: 'assistant', content: answer, sources, follow_ups, used_watched_only, created_at: new Date(now.getTime() + 1) },
  ];
};

/**
 * Saves a question with its answer, only after the answer exists, so a failed
 * model call leaves the thread as it was and the person can ask again. The
 * oldest messages roll off past the cap. Two first questions at once meet at
 * the unique index and the loser adds to the winner's thread.
 */
export async function appendTurn(userId: string, scope: AskScope, turn: Turn): Promise<ILearningAiThread> {
  const filter = { user_id: new Types.ObjectId(userId), scope: scope.key };
  const update = {
    $setOnInsert: { portal: scope.portal, tutorial_id: scope.tutorialId },
    $push: { messages: { $each: turnMessages(turn), $slice: -THREAD_CAP } },
  };
  try {
    return (await LearningAiThreadModel.findOneAndUpdate(filter, update, { upsert: true, new: true })) as ILearningAiThread;
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    return (await LearningAiThreadModel.findOneAndUpdate(filter, update, { new: true })) as ILearningAiThread;
  }
}

/** Deletes one of the person's threads; false when it was not theirs or not there. */
export async function deleteThread(userId: string, threadId: string): Promise<boolean> {
  const { deletedCount } = await LearningAiThreadModel.deleteOne({ _id: new Types.ObjectId(threadId), user_id: new Types.ObjectId(userId) });
  return deletedCount > 0;
}
