import { GraphQLError } from 'graphql';
import { Schema, model } from 'mongoose';
import { z } from 'zod';
import { appFormat } from '@utils/app-time';
import { TIME_OF_DAY } from '@utils/regex';
import { wordsOf } from './social.autoReply.match';
import { REPLY_LANGUAGES, type ReplyLanguage } from './social.reply.language';
import { REPLY_BASES, REPLY_PROMPT_MAX, readReplyOptions, type ReplyBasis } from './social.reply.options';
import { loadSocialSettings } from './social.settings';

/**
 * Marketing → Direct Messages → Automation: how the AI answers chats by itself
 * (social.aiReply.ts), when it hands a chat to a person, the one follow-up it
 * may send, and what is kept tidy without anyone pressing a button. One
 * document; every save goes through the change log like any other model.
 *
 * What no setting can loosen is in code: Meta's window, the person's opt-out,
 * the checks on what comes in and goes out (social.aiReply.guard.ts) and the
 * facts the AI may use (social.aiReply.facts.ts).
 */
export const AI_REPLY_TONES = ['FRIENDLY', 'PROFESSIONAL', 'PLAYFUL', 'CONCISE'] as const;
export type AiReplyTone = (typeof AI_REPLY_TONES)[number];

/** At any hour, only between two times of day, or only outside them (a day may cross midnight). */
export const AI_REPLY_SCHEDULES = ['ALWAYS', 'BETWEEN', 'OUTSIDE'] as const;
export type AiReplySchedule = (typeof AI_REPLY_SCHEDULES)[number];

export interface DmAutomation {
  /** The master switch of every chat's auto-reply. */
  ai_reply_enabled: boolean;
  /** Every chat is answered, but for those a person switched off (social.aiReply.scope.ts). */
  ai_reply_all_chats: boolean;
  /** A new chat starts with the AI answering it. */
  ai_reply_new_chats: boolean;
  /** Each answer waits in Approvals instead of going out at once. */
  ai_reply_approval: boolean;
  /** Seconds it waits after the person's last message, so several in a row get one answer. */
  ai_reply_delay_seconds: number;
  ai_reply_schedule: AiReplySchedule;
  /** HH:mm, in the admin's time zone. */
  ai_reply_from: string;
  ai_reply_to: string;
  /** The most answers one chat gets in 24 hours. */
  ai_reply_chat_cap: number;
  /** The most answers one account sends in 24 hours. */
  ai_reply_account_cap: number;
  ai_reply_tone: AiReplyTone;
  /** What a chat whose own switch chose nothing is answered by, and in which language. */
  ai_reply_basis: ReplyBasis;
  /** What the team asks for; '' by HISTORY. */
  ai_reply_prompt: string;
  ai_reply_language: ReplyLanguage;
  /** Facts the team lets the AI tell anyone, beside the public pods and FAQs. */
  ai_reply_knowledge: string;
  /** Said once, at the start of the AI's first answer in a chat; empty says nothing. */
  ai_reply_disclosure: string;
  /** A message that holds one of these goes to a person. */
  ai_reply_handoff_keywords: string[];
  /** What the person is told when a chat goes to a person; empty says nothing. */
  ai_reply_handoff_message: string;
  /** One follow-up when the person has gone quiet, inside Meta's window. */
  follow_up_enabled: boolean;
  follow_up_hours: number;
  /** The AI reads how the person feels after each new message. */
  auto_sentiment: boolean;
  /** A chat whose handle, phone or email is on exactly one lead is mapped to it. */
  auto_map_leads: boolean;
  /** A chat the AI calls a hot lead is put in the lead pipeline. */
  auto_lead_from_hot: boolean;
  /** Answered chats with nothing new for this many days are marked done; 0 never. */
  auto_close_days: number;
}

export const DM_AUTOMATION_DEFAULTS: Readonly<DmAutomation> = {
  ai_reply_enabled: true,
  ai_reply_all_chats: false,
  ai_reply_new_chats: false,
  ai_reply_approval: false,
  ai_reply_delay_seconds: 10,
  ai_reply_schedule: 'ALWAYS',
  ai_reply_from: '20:00',
  ai_reply_to: '09:00',
  ai_reply_chat_cap: 20,
  ai_reply_account_cap: 200,
  ai_reply_tone: 'FRIENDLY',
  ai_reply_basis: 'HISTORY',
  ai_reply_prompt: '',
  ai_reply_language: 'AUTO',
  ai_reply_knowledge: '',
  ai_reply_disclosure: 'You’re chatting with Duncit’s AI assistant. Reply HUMAN any time for our team.',
  ai_reply_handoff_keywords: ['HUMAN', 'AGENT', 'REAL PERSON', 'CALL ME'],
  ai_reply_handoff_message: 'Thanks for writing. Someone from our team will reply to you here soon.',
  follow_up_enabled: false,
  follow_up_hours: 4,
  auto_sentiment: true,
  auto_map_leads: true,
  auto_lead_from_hot: false,
  auto_close_days: 0,
};

/** What a save may hold; the Automation form carries the same bounds. */
export const DM_AUTOMATION_LIMITS = {
  delay: { min: 5, max: 600 },
  chatCap: { min: 1, max: 100 },
  accountCap: { min: 1, max: 1000 },
  followUpHours: { min: 1, max: 20 },
  closeDays: { min: 0, max: 90 },
  knowledge: 4000,
  disclosure: 200,
  handoffMessage: 500,
  keywords: 20,
  keyword: 30,
} as const;

const whole = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);
const keywords = z
  .array(z.string().trim().min(1).max(DM_AUTOMATION_LIMITS.keyword))
  .max(DM_AUTOMATION_LIMITS.keywords)
  .transform((list) => [...new Set(list.map((word) => wordsOf(word).join(' ')).filter(Boolean))]);

export const dmAutomationInput = z
  .object({
    ai_reply_enabled: z.boolean(),
    ai_reply_all_chats: z.boolean(),
    ai_reply_new_chats: z.boolean(),
    ai_reply_approval: z.boolean(),
    ai_reply_delay_seconds: whole(DM_AUTOMATION_LIMITS.delay),
    ai_reply_schedule: z.enum(AI_REPLY_SCHEDULES),
    ai_reply_from: z.string().regex(TIME_OF_DAY),
    ai_reply_to: z.string().regex(TIME_OF_DAY),
    ai_reply_chat_cap: whole(DM_AUTOMATION_LIMITS.chatCap),
    ai_reply_account_cap: whole(DM_AUTOMATION_LIMITS.accountCap),
    ai_reply_tone: z.enum(AI_REPLY_TONES),
    ai_reply_basis: z.enum(REPLY_BASES),
    ai_reply_prompt: z.string().trim().max(REPLY_PROMPT_MAX),
    ai_reply_language: z.enum(REPLY_LANGUAGES),
    ai_reply_knowledge: z.string().trim().max(DM_AUTOMATION_LIMITS.knowledge),
    ai_reply_disclosure: z.string().trim().max(DM_AUTOMATION_LIMITS.disclosure),
    ai_reply_handoff_keywords: keywords,
    ai_reply_handoff_message: z.string().trim().max(DM_AUTOMATION_LIMITS.handoffMessage),
    follow_up_enabled: z.boolean(),
    follow_up_hours: whole(DM_AUTOMATION_LIMITS.followUpHours),
    auto_sentiment: z.boolean(),
    auto_map_leads: z.boolean(),
    auto_lead_from_hot: z.boolean(),
    auto_close_days: whole(DM_AUTOMATION_LIMITS.closeDays),
  })
  .strict();

const D = DM_AUTOMATION_DEFAULTS;
const automationSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    ai_reply_enabled: { type: Boolean, default: D.ai_reply_enabled },
    ai_reply_all_chats: { type: Boolean, default: D.ai_reply_all_chats },
    ai_reply_new_chats: { type: Boolean, default: D.ai_reply_new_chats },
    ai_reply_approval: { type: Boolean, default: D.ai_reply_approval },
    ai_reply_delay_seconds: { type: Number, default: D.ai_reply_delay_seconds },
    ai_reply_schedule: { type: String, enum: AI_REPLY_SCHEDULES, default: D.ai_reply_schedule },
    ai_reply_from: { type: String, default: D.ai_reply_from },
    ai_reply_to: { type: String, default: D.ai_reply_to },
    ai_reply_chat_cap: { type: Number, default: D.ai_reply_chat_cap },
    ai_reply_account_cap: { type: Number, default: D.ai_reply_account_cap },
    ai_reply_tone: { type: String, enum: AI_REPLY_TONES, default: D.ai_reply_tone },
    ai_reply_basis: { type: String, enum: REPLY_BASES, default: D.ai_reply_basis },
    ai_reply_prompt: { type: String, default: D.ai_reply_prompt },
    ai_reply_language: { type: String, enum: REPLY_LANGUAGES, default: D.ai_reply_language },
    ai_reply_knowledge: { type: String, default: D.ai_reply_knowledge },
    ai_reply_disclosure: { type: String, default: D.ai_reply_disclosure },
    ai_reply_handoff_keywords: { type: [String], default: () => [...D.ai_reply_handoff_keywords] },
    ai_reply_handoff_message: { type: String, default: D.ai_reply_handoff_message },
    follow_up_enabled: { type: Boolean, default: D.follow_up_enabled },
    follow_up_hours: { type: Number, default: D.follow_up_hours },
    auto_sentiment: { type: Boolean, default: D.auto_sentiment },
    auto_map_leads: { type: Boolean, default: D.auto_map_leads },
    auto_lead_from_hot: { type: Boolean, default: D.auto_lead_from_hot },
    auto_close_days: { type: Number, default: D.auto_close_days },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SocialDmAutomationModel = model('SocialDmAutomation', automationSchema, 'social_dm_automation');

/** Read on every inbound message, so kept for a short while in this process; a save here clears it at once. */
const CACHE_TTL_MS = 30_000;
let cached: { at: number; value: DmAutomation } | null = null;

const pick = (doc: Partial<DmAutomation> | null): DmAutomation => {
  const out: DmAutomation = { ...D, ai_reply_handoff_keywords: [...D.ai_reply_handoff_keywords] };
  for (const key of Object.keys(D) as (keyof DmAutomation)[]) {
    const value = doc?.[key];
    if (value !== undefined) Object.assign(out, { [key]: value });
  }
  return out;
};

export async function loadDmAutomation(now = Date.now()): Promise<DmAutomation> {
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;
  const doc = await SocialDmAutomationModel.findOne({ key: 'default' }).lean<Partial<DmAutomation>>();
  cached = { at: now, value: pick(doc) };
  return cached.value;
}

/** Forget the cached copy (a save, or a test that wrote the document directly). */
export const resetDmAutomationCache = () => {
  cached = null;
};

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

export async function saveDmAutomation(input: unknown, userId: string): Promise<DmAutomation> {
  const parsed = dmAutomationInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    badInput(`${issue.path.join('.') || 'settings'}: ${issue.message}`);
  }
  const settings = parsed.data;
  if (settings.ai_reply_schedule !== 'ALWAYS' && settings.ai_reply_from === settings.ai_reply_to) {
    badInput('ai_reply_to: the two times must differ');
  }
  // STOP is an opt-out, never a request for a person.
  const social = await loadSocialSettings();
  const reserved = new Set([...social.opt_out_keywords, ...social.opt_in_keywords].map((word) => wordsOf(word).join(' ')));
  const clash = settings.ai_reply_handoff_keywords.filter((word) => reserved.has(word));
  if (clash.length > 0) badInput(`ai_reply_handoff_keywords: ${clash.join(', ')} is a stop or start keyword in Social Settings`);
  const { prompt } = readReplyOptions({ basis: settings.ai_reply_basis, prompt: settings.ai_reply_prompt, language: settings.ai_reply_language });
  await SocialDmAutomationModel.updateOne({ key: 'default' }, { $set: { ...settings, ai_reply_prompt: prompt, updated_by: userId } }, { upsert: true });
  resetDmAutomationCache();
  return loadDmAutomation();
}

/** Whether the AI may answer at this hour, in the admin's time zone. */
export function withinSchedule(settings: Pick<DmAutomation, 'ai_reply_schedule' | 'ai_reply_from' | 'ai_reply_to'>, now = new Date()): boolean {
  if (settings.ai_reply_schedule === 'ALWAYS') return true;
  const { ai_reply_from: from, ai_reply_to: to } = settings;
  const at = appFormat(now, 'HH:mm');
  // "20:00 to 09:00" crosses midnight: inside is after the first or before the second.
  const inside = from < to ? at >= from && at < to : at >= from || at < to;
  return settings.ai_reply_schedule === 'BETWEEN' ? inside : !inside;
}
