import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialSeverity } from '../../social-accounts-page/queries';
import { CATEGORIES } from '../comment-copy';
import type { SocialCommentAction, SocialCommentCategory, SocialCommentReplySource, SocialCommentSettings, SocialCommentSettingsInput } from '../comments.queries';
import type { CommentAccount } from '../queries';

/** The server refuses anything outside these (social.comment.settings.ts); the form says so first. */
export const COMMENT_LIMITS = {
  max_age_hours: { min: 1, max: 168 },
  delete_daily_cap: { min: 0, max: 200 },
  reply_daily_cap: { min: 0, max: 500 },
  reply_delay_minutes: { min: 0, max: 240 },
  reply_person_gap_hours: { min: 0, max: 168 },
  templates: { max: 10, length: 250 },
  hold_words: { max: 40, length: 40 },
} as const;

/** What each kind of comment may be set to: praise is never deleted, and what is flagged is never answered. */
export const POSITIVE_ACTIONS = ['NONE', 'REPLY'] as const satisfies readonly SocialCommentAction[];
export const NEGATIVE_ACTIONS = ['NONE', 'REPLY', 'DELETE'] as const satisfies readonly SocialCommentAction[];
export const FLAGGED_ACTIONS = ['NONE', 'DELETE'] as const satisfies readonly SocialCommentAction[];
export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const satisfies readonly SocialSeverity[];
export const REPLY_SOURCES = ['AI', 'TEMPLATE'] as const satisfies readonly SocialCommentReplySource[];

/** The saved replies are typed one per line, and the held words as one comma-separated line. */
export interface CommentSettingsFormValues {
  enabled: boolean;
  account_ids: string[];
  max_age_hours: number;
  positive_action: (typeof POSITIVE_ACTIONS)[number];
  neutral_action: (typeof POSITIVE_ACTIONS)[number];
  negative_action: (typeof NEGATIVE_ACTIONS)[number];
  flagged_action: (typeof FLAGGED_ACTIONS)[number];
  delete_categories: SocialCommentCategory[];
  delete_min_severity: SocialSeverity;
  delete_requires_approval: boolean;
  delete_daily_cap: number;
  reply_requires_approval: boolean;
  reply_source: SocialCommentReplySource;
  positive_templates: string;
  neutral_templates: string;
  negative_templates: string;
  reply_delay_minutes: number;
  reply_daily_cap: number;
  reply_person_gap_hours: number;
  hold_words: string;
}

/** One entry per part, trimmed and without blanks. */
const partsOf = (text: string, separator: string): string[] =>
  text
    .split(separator)
    .map((part) => part.trim())
    .filter(Boolean);

export const templateList = (text: string): string[] => partsOf(text, '\n');
/** "refund, Payment ,refund" → ["REFUND", "PAYMENT"]: upper-cased and once each, as the server compares them. */
export const holdWordList = (text: string): string[] => [...new Set(partsOf(text, ',').map((word) => word.toUpperCase()))];

/** A stored action the form has no choice for reads as "leave it to a person". */
const oneOf = <T extends SocialCommentAction>(value: SocialCommentAction, allowed: readonly T[]): T | 'NONE' => allowed.find((action) => action === value) ?? 'NONE';

export const commentSettingsValues = (settings: SocialCommentSettings): CommentSettingsFormValues => ({
  enabled: settings.enabled,
  account_ids: settings.account_ids,
  max_age_hours: settings.max_age_hours,
  positive_action: oneOf(settings.positive_action, POSITIVE_ACTIONS),
  neutral_action: oneOf(settings.neutral_action, POSITIVE_ACTIONS),
  negative_action: oneOf(settings.negative_action, NEGATIVE_ACTIONS),
  flagged_action: oneOf(settings.flagged_action, FLAGGED_ACTIONS),
  delete_categories: settings.delete_categories,
  delete_min_severity: settings.delete_min_severity,
  delete_requires_approval: settings.delete_requires_approval,
  delete_daily_cap: settings.delete_daily_cap,
  reply_requires_approval: settings.reply_requires_approval,
  reply_source: settings.reply_source,
  positive_templates: settings.positive_templates.join('\n'),
  neutral_templates: settings.neutral_templates.join('\n'),
  negative_templates: settings.negative_templates.join('\n'),
  reply_delay_minutes: settings.reply_delay_minutes,
  reply_daily_cap: settings.reply_daily_cap,
  reply_person_gap_hours: settings.reply_person_gap_hours,
  hold_words: settings.hold_words.join(', '),
});

export const commentSettingsInput = (values: CommentSettingsFormValues): SocialCommentSettingsInput => ({
  ...values,
  positive_templates: templateList(values.positive_templates),
  neutral_templates: templateList(values.neutral_templates),
  negative_templates: templateList(values.negative_templates),
  hold_words: holdWordList(values.hold_words),
});

const whole = (t: Translate, { min, max }: { min: number; max: number }) =>
  z.coerce
    .number()
    .int(t('marketing.comments.wholeNumber'))
    .min(min, t('marketing.comments.numberRange', { vars: { min, max } }))
    .max(max, t('marketing.comments.numberRange', { vars: { min, max } }));

const templates = (t: Translate) => {
  const { max, length } = COMMENT_LIMITS.templates;
  return z
    .string()
    .refine((text) => templateList(text).length <= max, t('marketing.comments.tooManyTemplates', { vars: { max } }))
    .refine((text) => templateList(text).every((reply) => reply.length <= length), t('marketing.comments.templateTooLong', { vars: { max: length } }));
};

const holdWords = (t: Translate) => {
  const { max, length } = COMMENT_LIMITS.hold_words;
  return z
    .string()
    .refine((text) => holdWordList(text).length <= max, t('marketing.comments.tooManyWords', { vars: { max } }))
    .refine((text) => holdWordList(text).every((word) => word.length <= length), t('marketing.comments.wordTooLong', { vars: { max: length } }));
};

const SENTIMENTS = ['positive', 'neutral', 'negative'] as const;

export const commentSettingsSchema = (t: Translate) =>
  z
    .object({
      enabled: z.boolean(),
      account_ids: z.array(z.string()),
      max_age_hours: whole(t, COMMENT_LIMITS.max_age_hours),
      positive_action: z.enum(POSITIVE_ACTIONS),
      neutral_action: z.enum(POSITIVE_ACTIONS),
      negative_action: z.enum(NEGATIVE_ACTIONS),
      flagged_action: z.enum(FLAGGED_ACTIONS),
      delete_categories: z.array(z.enum(CATEGORIES)),
      delete_min_severity: z.enum(SEVERITIES),
      delete_requires_approval: z.boolean(),
      delete_daily_cap: whole(t, COMMENT_LIMITS.delete_daily_cap),
      reply_requires_approval: z.boolean(),
      reply_source: z.enum(REPLY_SOURCES),
      positive_templates: templates(t),
      neutral_templates: templates(t),
      negative_templates: templates(t),
      reply_delay_minutes: whole(t, COMMENT_LIMITS.reply_delay_minutes),
      reply_daily_cap: whole(t, COMMENT_LIMITS.reply_daily_cap),
      reply_person_gap_hours: whole(t, COMMENT_LIMITS.reply_person_gap_hours),
      hold_words: holdWords(t),
    })
    .superRefine((values, ctx) => {
      if (values.flagged_action === 'DELETE' && values.delete_categories.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['delete_categories'], message: t('marketing.comments.categoriesRequired') });
      }
      if (values.reply_source !== 'TEMPLATE') return;
      for (const sentiment of SENTIMENTS) {
        if (values[`${sentiment}_action`] === 'REPLY' && templateList(values[`${sentiment}_templates`]).length === 0) {
          ctx.addIssue({ code: 'custom', path: [`${sentiment}_templates`], message: t('marketing.comments.templatesRequired') });
        }
      }
    });

export interface CommentSettingsFormProps {
  settings: SocialCommentSettings;
  accounts: readonly CommentAccount[];
  /** Only a manager may change Settings; everyone else reads them. */
  canEdit: boolean;
  onSubmit: (input: SocialCommentSettingsInput) => Promise<void>;
}
