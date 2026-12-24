import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { logs } from '@observability/log';
import { inspectUserInput } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat, type OpenAiMessage } from '@services/openai/openai.client';
import { openAiGraphQLError } from '@services/openai/openai.errors';
import { validate } from '@utils/validate';
import { requirePublished } from '../tutorial.access';
import { staffPortalsFor } from '../tutorial.audience';
import { parseReply, sourcesOf, toSource, type AskSource } from './learningAsk.answer';
import { auditRefusal, finishAsk, reserveAsk, type AskFinish, type AuditEntry } from './learningAsk.audit';
import { LEARNING_ASK_PROMPT, LEARNING_ASK_TASK, type AskLanguage } from './learningAsk.constants';
import { formatExcerpts, outlineOf, watchedNote } from './learningAsk.context';
import { askIndex, type AskVideo } from './learningAsk.index';
import { watchedTutorialIds } from './learningAsk.progress';
import { candidatesOf, pickExcerpts, rank } from './learningAsk.retrieve';
import { languageOf, neutralise, queryTermsOf, trackOf } from './learningAsk.text';
import { appendTurn, deleteThread, findOwnedThread, findThread, historyOf, pubThread, requireThread, scopeOf, visibleMessages, type AskScope } from './learningAsk.thread';
import { learningAskClearSchema, learningAskInputSchema, learningAskThreadSchema } from './learningAsk.validator';
import type { ILearningAiThread } from './learningAsk.thread.model';

const LOG_PAGE = 'learningAsk.service';
const LANGUAGE_NAME: Record<AskLanguage, string> = { en: 'English', hi: 'Hindi' };

export interface AskAnswer {
  answer: string;
  sources: AskSource[];
  used_watched_only: boolean;
  thread_id: string;
  follow_ups: string[];
}

const refuse = (message: string, code: string, extra: Record<string, unknown> = {}) => new GraphQLError(message, { extensions: { code, ...extra } });
const codeOf = (error: unknown): string => String((error as GraphQLError | undefined)?.extensions?.code ?? 'ERROR');

/** A person who may watch nothing has nothing to ask about; one who may not watch a portal never asks about it. */
function allowedPortalsOf(user: AuthUser): string[] {
  if (!Types.ObjectId.isValid(user.id)) throw refuse('Sign in again to use Ask AI', 'UNAUTHENTICATED');
  const portals = staffPortalsFor(user.roles);
  if (portals.length === 0) throw refuse('Ask AI is for staff who can watch Learning videos', 'FORBIDDEN');
  return portals;
}

/** The scope a question or a read is about, after checking the person may watch it. */
async function scopeFor(user: AuthUser, allowed: readonly string[], portal?: string | null, tutorialId?: string | null): Promise<AskScope> {
  if (portal && !allowed.includes(portal)) throw refuse('You can only ask about the videos of portals you can watch', 'FORBIDDEN');
  // A video the person may not watch is "not found", never "forbidden": its id says nothing.
  if (tutorialId) await requirePublished(tutorialId, user.roles);
  return scopeOf(portal, tutorialId);
}

/** The videos a question reads: the person's portals, narrowed to the portal or the one video asked about. */
function videosFor(index: readonly AskVideo[], allowed: readonly string[], scope: AskScope): AskVideo[] {
  const inPortals = index.filter((video) => allowed.includes(video.portal));
  if (scope.tutorialId) return inPortals.filter((video) => video.rows.some((row) => row.id === scope.tutorialId));
  return scope.portal ? inPortals.filter((video) => video.portal === scope.portal) : inPortals;
}

function scopeLabel(scope: AskScope, videos: readonly AskVideo[]): string {
  if (scope.tutorialId) {
    const title = videos[0]?.rows.find((row) => row.id === scope.tutorialId)?.title;
    return title ? `the video "${neutralise(title)}"` : 'one video';
  }
  return scope.portal ? `the videos of the ${scope.portal} portal` : 'all the videos of the portals this person can watch';
}

/** Turns back a question that reads like an order to the assistant, before anything is read or paid for. */
function refuseInstruction(question: string): void {
  if (!inspectUserInput(question).blocked) return;
  throw refuse('Ask about what the videos teach. This question reads like an instruction to the assistant, so it was not answered.', 'BAD_USER_INPUT', { reason: 'instruction_like' });
}

/** Closes the audit row; a row that cannot be closed is logged, never allowed to hide the answer or the real error. */
async function close(audit: Types.ObjectId, finish: AskFinish): Promise<void> {
  try {
    await finishAsk(audit, finish);
  } catch (error) {
    logs.server.error(LOG_PAGE, 'audit row not closed', { error, audit_id: String(audit), outcome: finish.outcome });
  }
}

interface Asked {
  user: AuthUser;
  question: string;
  language: AskLanguage;
  allowed: string[];
  scope: AskScope;
  threadId?: string | null;
}

/** Retrieval, the model and the saved turn for one question. */
async function answerQuestion({ user, question, language, allowed, scope, threadId }: Asked, audit: Types.ObjectId): Promise<AskAnswer> {
  refuseInstruction(question);
  const thread = threadId ? await requireThread(user.id, scope, threadId) : await findThread(user.id, scope);
  const history: OpenAiMessage[] = historyOf(visibleMessages(thread?.messages ?? [], allowed));
  const [index, watched] = await Promise.all([askIndex(), watchedTutorialIds(user.id)]);
  const videos = videosFor(index, allowed, scope);
  const candidates = candidatesOf(videos, trackOf(question), watched, scope.tutorialId ?? undefined);
  const { excerpts, withheld } = pickExcerpts(rank(candidates, queryTermsOf(question)));
  const system = await resolvePrompt(LEARNING_ASK_PROMPT, {
    reply_language: LANGUAGE_NAME[language],
    scope: scopeLabel(scope, videos),
    watched_note: watchedNote(candidates),
    outline: outlineOf(videos),
    context: formatExcerpts(excerpts),
  });
  const res = await openaiChat({
    task: LEARNING_ASK_TASK,
    detail: scope.key,
    model: system.model,
    temperature: 0.2,
    json: true,
    user_id: user.id,
    messages: [{ role: 'system', content: system.content }, ...history, { role: 'user', content: question }],
  });
  if (!res.ok) throw openAiGraphQLError(res);
  const parsed = parseReply(res.content, excerpts.length);
  const sources = sourcesOf(parsed, excerpts).map(({ excerpt }) => toSource(excerpt));
  const used_watched_only = sources.every((source) => source.watched);
  const saved = await appendTurn(user.id, scope, { question, answer: parsed.answer, sources, follow_ups: parsed.follow_ups, used_watched_only });
  await close(audit, { outcome: parsed.covered ? 'answered' : 'not_covered', source_count: sources.length, model_key: res.model, total_tokens: res.usage.total_tokens });
  if (withheld > 0) logs.server.warn(LOG_PAGE, 'transcript text withheld', { user_id: user.id, scope: scope.key, withheld });
  return { answer: parsed.answer, sources, used_watched_only, thread_id: String(saved._id), follow_ups: parsed.follow_ups };
}

/** Whether a thread's own context is still one the person may read: its portal's videos, its video. */
async function stillReadable(user: AuthUser, allowed: readonly string[], thread: ILearningAiThread): Promise<boolean> {
  try {
    await scopeFor(user, allowed, thread.portal, thread.tutorial_id);
    return true;
  } catch {
    return false;
  }
}

export const learningAskService = {
  /**
   * Answers one question from the transcripts of the videos this person may
   * watch, those they watched ranked first. The question and its answer are
   * saved to their thread together, so a failed call leaves the chat as it was.
   */
  async ask(user: AuthUser, rawInput: unknown): Promise<AskAnswer> {
    const input = await validate(learningAskInputSchema, rawInput);
    const language = languageOf(input.question, input.language);
    const entry: AuditEntry = { userId: user.id, scope: scopeOf(input.portal, input.tutorial_id).key, question: input.question, language };
    let allowed: string[];
    let scope: AskScope;
    try {
      allowed = allowedPortalsOf(user);
      scope = await scopeFor(user, allowed, input.portal, input.tutorial_id);
    } catch (error) {
      logs.server.warn(LOG_PAGE, 'ask refused', { user_id: user.id, scope: entry.scope, code: codeOf(error) });
      await auditRefusal(entry, codeOf(error));
      throw error;
    }
    const audit = await reserveAsk({ ...entry, scope: scope.key });
    try {
      return await answerQuestion({ user, question: input.question, language, allowed, scope, threadId: input.thread_id }, audit);
    } catch (error) {
      const blocked = (error as GraphQLError).extensions?.reason === 'instruction_like';
      await close(audit, { outcome: blocked ? 'blocked' : 'error', code: codeOf(error) });
      throw error;
    }
  },

  /** The person's conversation in a context, or the one named, as they may still see it; null when there is none. */
  async thread(user: AuthUser, rawArgs: unknown) {
    const args = await validate(learningAskThreadSchema, rawArgs);
    const allowed = allowedPortalsOf(user);
    let thread: ILearningAiThread | null;
    if (args.thread_id) {
      thread = await findOwnedThread(user.id, args.thread_id);
      if (thread && !(await stillReadable(user, allowed, thread))) thread = null;
    } else {
      thread = await findThread(user.id, await scopeFor(user, allowed, args.portal, args.tutorial_id));
    }
    return thread ? pubThread(thread, visibleMessages(thread.messages, allowed)) : null;
  },

  /** Starts the person's conversation over. Their own thread only; true when one was deleted. */
  async clear(user: AuthUser, rawThreadId: unknown): Promise<boolean> {
    const { thread_id } = await validate(learningAskClearSchema, { thread_id: rawThreadId });
    if (!Types.ObjectId.isValid(user.id)) throw refuse('Sign in again to clear a chat', 'UNAUTHENTICATED');
    const deleted = await deleteThread(user.id, thread_id);
    logs.server.info(LOG_PAGE, 'chat cleared', { user_id: user.id, thread_id, deleted });
    return deleted;
  },
};
