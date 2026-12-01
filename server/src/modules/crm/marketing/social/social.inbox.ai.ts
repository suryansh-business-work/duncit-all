import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { fenceUntrusted } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { claudeDefaultModel, isClaudeModel } from '@services/anthropic/anthropic.client';
import { openaiChat } from '@services/openai/openai.client';
import { recordPlanCost } from '../agents/agent.cost';
import { userActor, withRun, type RunActor, type RunLinks } from '../runs/marketingRun.service';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc } from './social.conversation.model';
import { SocialAccountModel, SocialCommentModel, SocialPostModel } from './social.model';
import { factsFor } from './social.aiReply.facts';
import { loadDmAutomation } from './social.automation.settings';
import { REPLY_LIMIT } from './social.comment.access';
import { MESSAGES_READ, writtenIn, type ReplyLanguage, type SpokenLanguage, type WrittenIn } from './social.reply.language';
import { readReplyOptions } from './social.reply.options';
import { loadSocialSettings } from './social.settings';
import { DM_LIMIT } from './social.window';

/**
 * "Suggest reply" in the Inbox, for a comment and for a DM: the AI reads what
 * the person wrote (and the post, or the latest messages of the conversation)
 * and drafts an answer a person edits before sending. A DM's draft goes by the
 * chat or by what the marketer asks for, in the language they pick or the one
 * the person writes in (social.reply.options.ts). Nothing here sends.
 * Both turns come from the AI Library; Social Settings' reply guidelines are
 * added to the system turn. The model is the one the AI Library pins, else
 * Claude when an Anthropic key is set, else the OpenAI default — so drafts
 * keep working with whichever key the team has. Every suggestion is a
 * MarketingRun (INBOX_REPLY) with its tokens and cost. The comment automation
 * drafts here too, with a system turn of its own that answers nothing when a
 * person should (social.comment.automation.ts checks and sends it).
 */
const MAX_TOKENS = 800;
/** How many of a conversation's latest messages the draft reads, and how much of each. */
const DM_CONTEXT_MESSAGES = 12;
const DM_CONTEXT_CHARS = 500;
/** The person's latest messages the facts are looked up for. */
const DM_ASKED_MESSAGES = 3;

function fail(code: string, message: string, runId = ''): never {
  throw new GraphQLError(message, { extensions: { code, ...(runId ? { run_id: runId } : {}) } });
}

/** The draft from `{"reply": "..."}`, cut to what the network takes; '' when the answer cannot be read. */
export function parseDraft(content: string, limit: number): string {
  try {
    const parsed: unknown = JSON.parse(content);
    const reply = typeof parsed === 'object' && parsed !== null ? (parsed as { reply?: unknown }).reply : undefined;
    return typeof reply === 'string' ? reply.trim().slice(0, limit) : '';
  } catch {
    return '';
  }
}

/**
 * The model a draft runs on. A model the AI Library pins wins, unless it is a
 * Claude model and no Anthropic key is set — then, like an unpinned prompt
 * without the key, the draft goes to the OpenAI default ('') rather than
 * failing. With the key, an unpinned prompt runs on Claude's default.
 */
export async function draftModel(pinned: string): Promise<string> {
  if (pinned && !isClaudeModel(pinned)) return pinned;
  const anthropicKey = (await getRuntimeEnvValue('ANTHROPIC_API_KEY')).trim();
  if (!anthropicKey) return '';
  return pinned || claudeDefaultModel();
}

/** The system turn with the team's own guidelines, when Settings has any. */
export const withGuidelines = (system: string, guidelines: string): string =>
  guidelines ? `${system}\n\nThe team's own guidelines for replies — follow them:\n${guidelines}` : system;

interface DraftRequest {
  name: string;
  links: RunLinks;
  limit: number;
  detail: string;
  summary: string;
  /** The user turn the variables fill; a comment's unless said otherwise. */
  turn_key?: 'social.chat.reply.user';
  variables: Record<string, string>;
}

/** Who the draft is for: a person who will edit it, or the automation, whose empty answer means "leave it to a person". */
interface DraftBy {
  actor: RunActor;
  user_id?: string;
  system_key: 'social.inbox.reply' | 'social.comment.auto_reply' | 'social.chat.reply';
  may_be_empty: boolean;
}

async function draft(request: DraftRequest, by: DraftBy): Promise<{ text: string; run_id: string }> {
  const settings = await loadSocialSettings();
  let runId = '';
  try {
    const text = await withRun({ workflow: 'INBOX_REPLY', name: request.name, actor: by.actor, links: request.links }, async (run) => {
      runId = run.id;
      return run.step(
        'draft',
        'Draft a reply with AI',
        async () => {
          const [system, turn] = await Promise.all([
            resolvePrompt(by.system_key),
            resolvePrompt(request.turn_key ?? 'social.inbox.reply.user', { ...request.variables, limit: String(request.limit) }),
          ]);
          const res = await openaiChat({
            task: 'marketing.inbox_reply',
            model: await draftModel(system.model),
            json: true,
            max_tokens: MAX_TOKENS,
            messages: [
              { role: 'system', content: withGuidelines(system.content, settings.ai_reply_guidelines) },
              { role: 'user', content: turn.content },
            ],
            detail: request.detail,
            user_id: by.user_id,
          });
          if (!res.ok) throw new Error(res.message);
          await recordPlanCost(run, res.model, res.usage);
          const reply = parseDraft(res.content, request.limit);
          if (!reply && !by.may_be_empty) throw new Error('The AI answered in a form that could not be read — try again.');
          return reply;
        },
        { tool: 'claude.inbox_reply', input_summary: request.summary.slice(0, 200), summarize: (reply) => reply.slice(0, 200) }
      );
    });
    return { text, run_id: runId };
  } catch (error) {
    fail('AI_UNAVAILABLE', error instanceof Error ? error.message : String(error), runId);
  }
}

type Person = { id: string; email?: string | null };

const forPerson = async (user: Person): Promise<DraftBy> => ({
  actor: await userActor(user),
  user_id: user.id,
  system_key: 'social.inbox.reply',
  may_be_empty: false,
});

/** What a draft reads of a comment: its words, its post, who wrote it and the AI's verdict. */
async function commentRequest(id: string): Promise<DraftRequest> {
  const comment = isValidObjectId(id) ? await SocialCommentModel.findById(id).lean() : null;
  if (!comment) fail('NOT_FOUND', 'Comment not found');
  const [post, account] = await Promise.all([
    SocialPostModel.findById(comment.post_id).select('text').lean(),
    SocialAccountModel.findById(comment.account_id).select('name').lean(),
  ]);
  const who = comment.author_name || comment.author_handle || 'a comment';
  return {
    name: `Suggest a reply to ${who} on ${comment.platform}`,
    links: { account_id: comment.account_id, post_id: comment.post_id },
    limit: REPLY_LIMIT[comment.platform],
    detail: `comment:${id}`,
    summary: comment.text ?? '',
    variables: {
      platform: comment.platform,
      account: account?.name ?? '',
      post: (post?.text ?? '').slice(0, 1000),
      author: comment.author_name || comment.author_handle || '',
      comment: comment.text ?? '',
      verdict: [comment.ai_sentiment, comment.ai_severity, comment.ai_reason].filter(Boolean).join(' · '),
    },
  };
}

export async function suggestReply(id: string, user: Person): Promise<{ text: string; run_id: string }> {
  return draft(await commentRequest(id), await forPerson(user));
}

/** The automation's draft; '' when the AI says a person should answer, or said nothing readable. */
export async function draftAutoReply(id: string, actor: RunActor): Promise<{ text: string; run_id: string }> {
  return draft(await commentRequest(id), { actor, system_key: 'social.comment.auto_reply', may_be_empty: true });
}

export interface DirectMessageDraft {
  text: string;
  run_id: string;
  /** The language it was written in; null when none was picked and the messages do not say. */
  language: SpokenLanguage | null;
}

/** One message as the model reads it; a file or sticker has no words of its own. */
const lineOf = (message: { direction: string; text?: string | null }): string =>
  JSON.stringify({ from: message.direction === 'IN' ? 'person' : 'duncit', text: (message.text || '[a file]').slice(0, DM_CONTEXT_CHARS) });

/** What a message into a chat is written in: the language picked, or the one the person's own messages are in. */
async function chatLanguage(id: string, picked: ReplyLanguage): Promise<WrittenIn> {
  if (picked !== 'AUTO') return writtenIn(picked, []);
  const theirs = await SocialMessageModel.find({ conversation_id: id, direction: 'IN' }).sort({ sent_at: -1 }).limit(MESSAGES_READ).select('text').lean();
  return writtenIn(picked, theirs.map((message) => message.text ?? '').reverse());
}

/** A draft for a direct message, by the chat or by the marketer's prompt, in the language picked or the person's own. */
export async function suggestDirectMessage(id: string, user: Person, input?: unknown): Promise<DirectMessageDraft> {
  const options = readReplyOptions(input);
  const conversation = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!conversation) fail('NOT_FOUND', 'Conversation not found');
  const [account, latest, language, settings] = await Promise.all([
    SocialAccountModel.findById(conversation.account_id).select('name').lean(),
    SocialMessageModel.find({ conversation_id: id }).sort({ sent_at: -1 }).limit(DM_CONTEXT_MESSAGES).select('direction text').lean(),
    chatLanguage(id, options.language),
    loadDmAutomation(),
  ]);
  // The same public facts the auto-reply answers from: what they say is not left blank.
  const asked = latest.filter((message) => message.direction === 'IN').slice(0, DM_ASKED_MESSAGES);
  const facts = await factsFor([...asked.map((message) => message.text ?? ''), options.prompt].join('\n'), settings);
  const who = conversation.participant.name || conversation.participant.username || 'a person';
  const drafted = await draft(
    {
      name: `Suggest a message to ${who} on ${conversation.platform}`,
      links: { account_id: conversation.account_id },
      limit: DM_LIMIT[conversation.platform] ?? 1000,
      detail: `conversation:${id}`,
      summary: conversation.last_message_text ?? '',
      turn_key: 'social.chat.reply.user',
      variables: {
        network: conversation.platform,
        account: account?.name ?? '',
        person: who,
        basis: options.basis,
        prompt: options.prompt || 'none',
        language: language.words,
        facts: fenceUntrusted('facts', facts.text),
        chat: fenceUntrusted('chat', [...latest].reverse().map(lineOf).join('\n')),
        verdict: [conversation.ai_sentiment, conversation.ai_severity, conversation.ai_reason].filter(Boolean).join(' · '),
      },
    },
    { ...(await forPerson(user)), system_key: 'social.chat.reply' }
  );
  return { ...drafted, language: language.language };
}
