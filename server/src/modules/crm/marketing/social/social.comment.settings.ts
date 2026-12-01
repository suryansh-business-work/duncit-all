import { GraphQLError } from 'graphql';
import { Schema, isValidObjectId, model } from 'mongoose';
import { z } from 'zod';
import { wordsOf } from './social.autoReply.match';
import {
  SOCIAL_COMMENT_CATEGORIES,
  SOCIAL_COMMENT_REPLY_SOURCES,
  type SocialCommentAction,
  type SocialCommentCategory,
  type SocialCommentReplySource,
} from './social.comment.types';
import { SocialAccountModel } from './social.model';
import { SOCIAL_SEVERITIES, type SocialSeverity } from './social.types';

/**
 * Marketing → Direct Messages → Comments → Settings: what the automation does
 * with a comment once the AI has read it, how its replies are worded, and the
 * limits it keeps to. One document; every save goes through the change log
 * like any other model. Off, and waiting for approval, until a manager says
 * otherwise.
 */
export interface CommentSettings {
  /** The master switch. */
  enabled: boolean;
  /** When it was last switched on: a comment left before then is never touched. */
  enabled_at: Date | null;
  /** The accounts it works for; empty means every connected account. */
  account_ids: string[];
  /** A comment older than this many hours is left alone. */
  max_age_hours: number;
  positive_action: SocialCommentAction;
  neutral_action: SocialCommentAction;
  /** Plain criticism: negative, but not flagged. */
  negative_action: SocialCommentAction;
  /** What the AI flagged for one of `delete_categories`, at `delete_min_severity` or worse. */
  flagged_action: SocialCommentAction;
  delete_categories: SocialCommentCategory[];
  delete_min_severity: SocialSeverity;
  /** Whether a delete waits in Approvals. */
  delete_requires_approval: boolean;
  /** The most comments one account has taken down in 24 hours. */
  delete_daily_cap: number;
  /** Whether a reply waits in Approvals. */
  reply_requires_approval: boolean;
  reply_source: SocialCommentReplySource;
  /** The saved replies, one of which is used, when `reply_source` is TEMPLATE. */
  positive_templates: string[];
  neutral_templates: string[];
  negative_templates: string[];
  /** Minutes an unattended reply waits before it goes out. */
  reply_delay_minutes: number;
  /** The most replies one account sends in 24 hours. */
  reply_daily_cap: number;
  /** One automated reply per person in this many hours; 0 answers every comment. */
  reply_person_gap_hours: number;
  /** A comment with one of these words is left to a person: no reply, no delete. */
  hold_words: string[];
}

export const COMMENT_SETTINGS_DEFAULTS: Readonly<CommentSettings> = {
  enabled: false,
  enabled_at: null,
  account_ids: [],
  max_age_hours: 24,
  positive_action: 'REPLY',
  neutral_action: 'NONE',
  negative_action: 'NONE',
  flagged_action: 'DELETE',
  delete_categories: ['ABUSE', 'HATE', 'THREAT', 'SEXUAL', 'SPAM', 'SCAM'],
  delete_min_severity: 'MEDIUM',
  delete_requires_approval: true,
  delete_daily_cap: 25,
  reply_requires_approval: true,
  reply_source: 'AI',
  positive_templates: [],
  neutral_templates: [],
  negative_templates: [],
  reply_delay_minutes: 2,
  reply_daily_cap: 50,
  reply_person_gap_hours: 24,
  hold_words: ['REFUND', 'PAYMENT', 'POLICE', 'LEGAL', 'ACCIDENT', 'INJURY'],
};

/** What a save may hold — the Settings form carries the same bounds. */
export const COMMENT_SETTINGS_LIMITS = {
  max_age_hours: { min: 1, max: 168 },
  delete_daily_cap: { min: 0, max: 200 },
  reply_daily_cap: { min: 0, max: 500 },
  reply_delay_minutes: { min: 0, max: 240 },
  reply_person_gap_hours: { min: 0, max: 168 },
  templates: { max: 10, length: 250 },
  hold_words: { max: 40, length: 40 },
  accounts: 50,
} as const;

const L = COMMENT_SETTINGS_LIMITS;
const whole = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);
const templates = z.array(z.string().trim().min(1).max(L.templates.length)).max(L.templates.max);

export const commentSettingsInput = z
  .object({
    enabled: z.boolean(),
    account_ids: z.array(z.string().trim().min(1)).max(L.accounts),
    max_age_hours: whole(L.max_age_hours),
    positive_action: z.enum(['NONE', 'REPLY']),
    neutral_action: z.enum(['NONE', 'REPLY']),
    negative_action: z.enum(['NONE', 'REPLY', 'DELETE']),
    flagged_action: z.enum(['NONE', 'DELETE']),
    delete_categories: z.array(z.enum(SOCIAL_COMMENT_CATEGORIES)).max(SOCIAL_COMMENT_CATEGORIES.length),
    delete_min_severity: z.enum(SOCIAL_SEVERITIES),
    delete_requires_approval: z.boolean(),
    delete_daily_cap: whole(L.delete_daily_cap),
    reply_requires_approval: z.boolean(),
    reply_source: z.enum(SOCIAL_COMMENT_REPLY_SOURCES),
    positive_templates: templates,
    neutral_templates: templates,
    negative_templates: templates,
    reply_delay_minutes: whole(L.reply_delay_minutes),
    reply_daily_cap: whole(L.reply_daily_cap),
    reply_person_gap_hours: whole(L.reply_person_gap_hours),
    hold_words: z.array(z.string().trim().min(1).max(L.hold_words.length)).max(L.hold_words.max),
  })
  .strict()
  .superRefine((values, ctx) => {
    if (values.flagged_action === 'DELETE' && values.delete_categories.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['delete_categories'], message: 'choose at least one reason to take a comment down' });
    }
    if (values.reply_source !== 'TEMPLATE') return;
    for (const sentiment of ['positive', 'neutral', 'negative'] as const) {
      if (values[`${sentiment}_action`] === 'REPLY' && values[`${sentiment}_templates`].length === 0) {
        ctx.addIssue({ code: 'custom', path: [`${sentiment}_templates`], message: 'write at least one saved reply' });
      }
    }
  })
  .transform((values) => ({
    ...values,
    account_ids: [...new Set(values.account_ids)],
    delete_categories: [...new Set(values.delete_categories)],
    hold_words: [...new Set(values.hold_words.map((word) => wordsOf(word).join(' ')).filter(Boolean))],
  }));

const D = COMMENT_SETTINGS_DEFAULTS;
const settingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    enabled: { type: Boolean, default: D.enabled },
    enabled_at: { type: Date, default: null },
    account_ids: { type: [String], default: [] },
    max_age_hours: { type: Number, default: D.max_age_hours },
    positive_action: { type: String, default: D.positive_action },
    neutral_action: { type: String, default: D.neutral_action },
    negative_action: { type: String, default: D.negative_action },
    flagged_action: { type: String, default: D.flagged_action },
    delete_categories: { type: [String], default: () => [...D.delete_categories] },
    delete_min_severity: { type: String, default: D.delete_min_severity },
    delete_requires_approval: { type: Boolean, default: D.delete_requires_approval },
    delete_daily_cap: { type: Number, default: D.delete_daily_cap },
    reply_requires_approval: { type: Boolean, default: D.reply_requires_approval },
    reply_source: { type: String, default: D.reply_source },
    positive_templates: { type: [String], default: [] },
    neutral_templates: { type: [String], default: [] },
    negative_templates: { type: [String], default: [] },
    reply_delay_minutes: { type: Number, default: D.reply_delay_minutes },
    reply_daily_cap: { type: Number, default: D.reply_daily_cap },
    reply_person_gap_hours: { type: Number, default: D.reply_person_gap_hours },
    hold_words: { type: [String], default: () => [...D.hold_words] },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const SocialCommentSettingsModel = model('SocialCommentSettings', settingsSchema, 'social_comment_settings');

/** The saved settings over the defaults, so a document from before a field existed reads whole. */
export async function loadCommentSettings(): Promise<CommentSettings> {
  const doc = await SocialCommentSettingsModel.findOne({ key: 'default' }).lean<Partial<CommentSettings>>();
  const out: CommentSettings = { ...D };
  for (const key of Object.keys(D) as (keyof CommentSettings)[]) {
    const value = doc?.[key];
    if (value !== undefined) Object.assign(out, { [key]: value });
  }
  return out;
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

export async function saveCommentSettings(input: unknown, userId: string): Promise<CommentSettings> {
  const parsed = commentSettingsInput.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    badInput(`${issue.path.join('.') || 'settings'}: ${issue.message}`);
  }
  const settings = parsed.data;
  if (settings.account_ids.some((id) => !isValidObjectId(id))) badInput('account_ids: an account is not known');
  const found = await SocialAccountModel.countDocuments({ _id: { $in: settings.account_ids } });
  if (found !== settings.account_ids.length) badInput('account_ids: an account is not connected any more');
  const before = await loadCommentSettings();
  const on = before.enabled && before.enabled_at ? before.enabled_at : new Date();
  await SocialCommentSettingsModel.updateOne(
    { key: 'default' },
    { $set: { ...settings, enabled_at: settings.enabled ? on : null, updated_by: userId } },
    { upsert: true }
  );
  return loadCommentSettings();
}
