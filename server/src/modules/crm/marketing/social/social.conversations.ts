import { GraphQLError } from 'graphql';
import { isValidObjectId, type Types } from 'mongoose';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { marketingLeadService } from '../leads/marketingLead.service';
import { allUsersExist, ownerNamesOf } from '../userNames';
import { leadUrl, mappedLeads, profileUrl, type MappedLead } from './social.chat.leadNames';
import { pipelineLeads, type PipelineLead } from './social.chat.pipeline';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc, type SocialMessageDoc } from './social.conversation.model';
import { viewFilter } from './social.inbox';
import { answersChat } from './social.aiReply.scope';
import { loadDmAutomation, type DmAutomation } from './social.automation.settings';
import { SocialAccountModel } from './social.model';
import { loadSocialSettings } from './social.settings';
import type { SocialInboxStatus, SocialInboxView, SocialPlatform } from './social.types';
import { canDeleteMessage } from './social.chat.channels';
import { linkClicks, type LinkClicks } from './social.chat.links';
import { DM_LIMIT, missingDmPermission, windowOn } from './social.window';

/**
 * Marketing → Social → Inbox, the DM half: conversations listed, opened,
 * assigned and closed the way comments are (the same views, the same
 * statuses), and each one's thread with the state of Meta's window.
 */
const CONVERSATION_TABLE: TableEntityConfig = {
  searchFields: ['participant.username', 'participant.name', 'last_message_text'],
  sortFields: { last_message_at: 'last_message_at', unread_count: 'unread_count', chat_score: 'chat_score' },
  filterFields: {
    account_id: { type: 'enum' },
    platform: { type: 'enum' },
    status: { type: 'enum' },
    ai_status: { type: 'enum' },
    ai_sentiment: { type: 'enum' },
    ai_severity: { type: 'enum' },
    assigned_user_id: { type: 'string' },
    unread_count: { type: 'number' },
    chat_score: { type: 'number' },
    chat_label: { type: 'enum' },
    last_message_at: { type: 'date' },
  },
  defaultSort: { last_message_at: -1 },
};

/** The latest messages a thread shows. */
const THREAD_MESSAGES = 200;

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : null);
const idOrNull = (value: Types.ObjectId | string | null | undefined) => (value ? String(value) : null);

function notFound(): never {
  throw new GraphQLError('Conversation not found', { extensions: { code: 'NOT_FOUND' } });
}

interface Context {
  accounts: Map<string, string>;
  people: Map<string, string>;
  mapped: Map<string, MappedLead>;
  pipeline: Map<string, PipelineLead>;
  /** Settings' human_agent_replies: whether the 24 h – 7 day human agent reply is offered at all. */
  humanAgent: boolean;
  automation: DmAutomation;
}

/** The lead a chat is mapped to; null when it is to none, or to one that is gone. */
function pubMap(o: SocialConversationDoc, ctx: Context) {
  const map = o.lead_map;
  const lead = map ? ctx.mapped.get(`${map.type}:${String(map.id)}`) : undefined;
  if (!map || !lead) return null;
  const id = String(map.id);
  return { type: map.type, lead_id: id, name: lead.name, image_url: lead.image_url, url: leadUrl(map.type, id), auto: map.auto, by_name: map.by_name, at: iso(map.at) };
}

/** Whether the AI answers the chat. A chat from before this existed never had it on. */
function pubAiReply({ ai_reply: ai }: SocialConversationDoc, ctx: Context) {
  return {
    enabled: answersChat(ai, ctx.automation),
    options: ai?.options ?? null,
    by_name: ai?.by_name ?? '',
    at: iso(ai?.at),
    paused: Boolean(ai?.paused_at),
    paused_at: iso(ai?.paused_at),
    pause_reason: ai?.pause_reason ?? null,
    waiting: Boolean(ai?.due_at),
  };
}

function pubSentiment({ sentiment }: SocialConversationDoc) {
  if (!sentiment) return null;
  return {
    score: sentiment.score,
    mood: sentiment.mood,
    trend: sentiment.trend,
    urgency: sentiment.urgency,
    emotions: [...sentiment.emotions],
    reason: sentiment.reason,
    advice: [...sentiment.advice],
    read_at: iso(sentiment.read_at),
    history: sentiment.history.map((point) => ({ score: point.score, at: iso(point.at) })),
  };
}

function pubConversation(o: SocialConversationDoc, ctx: Context, now = Date.now()) {
  const window = windowOn(o.platform, o.last_inbound_at, now, ctx.humanAgent);
  const assignee = idOrNull(o.assigned_user_id);
  const marketingLead = idOrNull(o.marketing_lead_id);
  return {
    id: String(o._id),
    account_id: o.account_id,
    account_name: ctx.accounts.get(o.account_id) ?? '',
    platform: o.platform,
    participant: {
      external_id: o.participant?.external_id ?? '',
      username: o.participant?.username ?? '',
      name: o.participant?.name ?? '',
      avatar_url: o.participant?.avatar_url ?? '',
      profile_url: profileUrl(o.platform, o.participant?.username ?? ''),
    },
    last_message_at: iso(o.last_message_at),
    last_inbound_at: iso(o.last_inbound_at),
    last_message_text: o.last_message_text ?? '',
    unread_count: o.unread_count ?? 0,
    status: o.status,
    assigned_user_id: assignee,
    assigned_name: assignee ? ctx.people.get(assignee) ?? null : null,
    ai_status: o.ai_status,
    ai_sentiment: o.ai_sentiment ?? null,
    ai_severity: o.ai_severity ?? null,
    chat_score: o.chat_score ?? null,
    chat_label: o.chat_label ?? null,
    chat_score_reason: o.chat_score_reason ?? '',
    chat_scored_at: iso(o.chat_scored_at),
    opted_out: Boolean(o.opted_out),
    ig_lead_id: idOrNull(o.ig_lead_id),
    marketing_lead_id: marketingLead,
    mapped_lead: pubMap(o, ctx),
    pipeline_lead: marketingLead ? ctx.pipeline.get(marketingLead) ?? null : null,
    ai_reply: pubAiReply(o, ctx),
    sentiment: pubSentiment(o),
    window_state: window.state,
    window_closes_at: iso(window.closes_at),
  };
}

async function context(docs: SocialConversationDoc[]): Promise<Context> {
  const ids = [...new Set(docs.map((doc) => doc.account_id))];
  const [accounts, people, settings, automation, mapped, pipeline] = await Promise.all([
    SocialAccountModel.find({ _id: { $in: ids } }).select('name handle').lean(),
    ownerNamesOf(docs.map((doc) => ({ owner_user_id: doc.assigned_user_id }))),
    loadSocialSettings(),
    loadDmAutomation(),
    mappedLeads(docs),
    pipelineLeads(docs.map((doc) => idOrNull(doc.marketing_lead_id))),
  ]);
  return { accounts: new Map(accounts.map((a) => [String(a._id), a.name || a.handle || ''])), people, mapped, pipeline, humanAgent: settings.human_agent_replies, automation };
}

type StoredMessage = Pick<SocialMessageDoc, 'text' | 'attachments' | 'links' | 'location'>;

/** A message's words, files, place and tracked links. */
const contentOf = (o: StoredMessage, clicks: LinkClicks) => ({
  text: o.text ?? '',
  attachments: (o.attachments ?? []).map((item) => ({ type: item.type ?? '', url: item.url ?? '', name: item.name ?? '' })),
  location: o.location ? { latitude: o.location.latitude, longitude: o.location.longitude, label: o.location.label ?? '' } : null,
  links: (o.links ?? []).map((link) => {
    const opened = clicks.get(link.short_link_id);
    return { id: link.short_link_id, url: link.url, short_url: link.short_url, clicks: opened?.clicks ?? 0, last_clicked_at: iso(opened?.last_clicked_at) };
  }),
});

const NOTHING: StoredMessage = { text: '', attachments: [] as never, links: [] as never, location: null };

/** A message as the chat shows it; one deleted on the network keeps its row but not its words. */
function pubMessage(o: SocialMessageDoc, platform: SocialPlatform, clicks: LinkClicks) {
  return {
    id: String(o._id),
    direction: o.direction,
    ...contentOf(o.deleted_at ? NOTHING : o, clicks),
    sent_at: iso(o.sent_at),
    status: o.status,
    error: o.error ?? '',
    sent_by_name: o.sent_by_name ?? '',
    automated: Boolean(o.automation_rule_id),
    tag: o.tag ?? '',
    deleted_at: iso(o.deleted_at),
    can_delete: canDeleteMessage(platform, o),
  };
}

/** Messages as the chat shows them, with the clicks of the links in them, in the order given. */
export async function pubMessages(messages: readonly SocialMessageDoc[], platform: SocialPlatform) {
  const clicks = await linkClicks(messages);
  return messages.map((message) => pubMessage(message, platform, clicks));
}

/** One conversation with its thread, and what would stop a reply before it is typed. */
export async function conversationThread(id: string) {
  const doc = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!doc) notFound();
  const [ctx, messages, account] = await Promise.all([
    context([doc]),
    SocialMessageModel.find({ conversation_id: id }).sort({ sent_at: -1 }).limit(THREAD_MESSAGES).lean<SocialMessageDoc[]>(),
    SocialAccountModel.findById(doc.account_id).select('platform scopes').lean(),
  ]);
  return {
    conversation: pubConversation(doc, ctx),
    // Read newest first to keep the latest; shown oldest first like any chat.
    messages: await pubMessages([...messages].reverse(), doc.platform),
    missing_permission: account ? missingDmPermission(account) : 'messaging',
    max_length: DM_LIMIT[doc.platform] ?? 1000,
  };
}

async function update(id: string, set: Record<string, unknown>) {
  const updated = isValidObjectId(id) ? await SocialConversationModel.updateOne({ _id: id }, { $set: set }) : null;
  if (!updated || updated.matchedCount === 0) notFound();
  return conversationThread(id);
}

/** The Inbox's slices, where a chat the AI gave to a person is flagged beside those it flagged. */
function chatView(view: SocialInboxView | null | undefined, userId: string): Record<string, unknown> {
  const filter = viewFilter(view, userId);
  if (view !== 'FLAGGED') return filter;
  const { ai_status, ...rest } = filter;
  return { ...rest, $or: [{ ai_status }, { 'ai_reply.paused_at': { $ne: null } }] };
}

export const socialConversations = {
  async table(input: TableQueryInput | null | undefined, view: SocialInboxView | null | undefined, userId: string) {
    const { docs, total, page, page_size } = await runTableQuery<SocialConversationDoc>(SocialConversationModel, chatView(view, userId), input, CONVERSATION_TABLE);
    const ctx = await context(docs);
    return { rows: docs.map((doc) => pubConversation(doc, ctx)), total, page, page_size };
  },

  /** The same four counts as the comment queue, for DMs. */
  async summary(userId: string) {
    const [open, flagged, unassigned, mine] = await Promise.all(
      (['OPEN', 'FLAGGED', 'UNASSIGNED', 'MINE'] as const).map((view) => SocialConversationModel.countDocuments(chatView(view, userId)))
    );
    return { open, flagged, unassigned, mine };
  },

  async assign(id: string, userId: string | null | undefined, actorId: string) {
    const assignee = userId?.trim() || null;
    if (assignee && !(await allUsersExist([assignee]))) {
      throw new GraphQLError('The assignee is not a known user', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const thread = await update(id, { assigned_user_id: assignee });
    logs.server.info('social-inbox', 'assignConversation', { conversation_id: id, assigned_user_id: assignee, by: actorId });
    return thread;
  },

  async setStatus(id: string, status: SocialInboxStatus, actorId: string) {
    const thread = await update(id, { status });
    logs.server.info('social-inbox', 'conversationStatus', { conversation_id: id, status, by: actorId });
    return thread;
  },

  /** Opening a conversation reads it. */
  markRead: (id: string) => update(id, { unread_count: 0 }),

  /** Every unread chat of one network read at once, from the sidebar. How many were unread is returned. */
  async markAllRead(platform: SocialPlatform, actorId: string): Promise<number> {
    const { modifiedCount } = await SocialConversationModel.updateMany({ platform, unread_count: { $gt: 0 } }, { $set: { unread_count: 0 } });
    logs.server.info('social-inbox', 'conversationsMarkedRead', { platform, count: modifiedCount, by: actorId });
    return modifiedCount;
  },
};

/**
 * "Create lead from this conversation": the person goes into the Marketing
 * pipeline through the one door every lead uses, so someone already there (by
 * Instagram handle) is matched rather than added twice, and the conversation
 * points at the lead from then on.
 */
export async function createLeadFromConversation(id: string, user: { id: string; email?: string | null }) {
  const doc = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!doc) notFound();
  const name = doc.participant?.name || doc.participant?.username || '';
  if (!name) throw new GraphQLError('This person has no name yet. Let the next sync read their profile, then try again.', { extensions: { code: 'BAD_USER_INPUT' } });
  const instagram = doc.platform === 'INSTAGRAM';
  const { lead, merged } = await marketingLeadService.create(
    { name, source: instagram ? 'INSTAGRAM' : 'MANUAL', instagram_handle: instagram ? doc.participant.username : '', stage: 'REPLIED' },
    user
  );
  await SocialConversationModel.updateOne({ _id: id }, { $set: { marketing_lead_id: lead.id } });
  logs.server.info('social-inbox', 'createLeadFromConversation', { conversation_id: id, lead_id: lead.id, merged, by: user.id });
  return { thread: await conversationThread(id), lead_id: lead.id, merged };
}
