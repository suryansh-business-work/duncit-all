import { z } from 'zod';
import type { Control } from 'react-hook-form';
import { TIME_OF_DAY_PATTERN } from '@duncit/forms';
import type { Translate } from '@duncit/shell';
import { REPLY_BASES, REPLY_LANGUAGES, checkPrompt } from '../../reply-options-form';
import { keywordList } from '../../../social-accounts-page/social-settings-form';
import type { SocialDmAutomation } from '../queries';

/** The server refuses anything outside these (social.automation.settings.ts); the form says so first. */
export const AUTOMATION_LIMITS = {
  ai_reply_delay_seconds: { min: 5, max: 600 },
  ai_reply_chat_cap: { min: 1, max: 100 },
  ai_reply_account_cap: { min: 1, max: 1000 },
  follow_up_hours: { min: 1, max: 20 },
  auto_close_days: { min: 0, max: 90 },
  keywords: { max: 20, length: 30 },
  knowledge: 4000,
  disclosure: 200,
  handoffMessage: 500,
} as const;

export type AutomationNumber = 'ai_reply_delay_seconds' | 'ai_reply_chat_cap' | 'ai_reply_account_cap' | 'follow_up_hours' | 'auto_close_days';
export type AutomationSwitch =
  | 'ai_reply_enabled'
  | 'ai_reply_all_chats'
  | 'ai_reply_new_chats'
  | 'ai_reply_approval'
  | 'follow_up_enabled'
  | 'auto_sentiment'
  | 'auto_map_leads'
  | 'auto_lead_from_hot';

/** The words that hand a chat over are typed as one comma-separated line. */
export interface DmAutomationValues extends Omit<SocialDmAutomation, 'ai_reply_handoff_keywords'> {
  ai_reply_handoff_keywords: string;
}

export type AutomationControl = Control<DmAutomationValues>;

export interface SectionProps {
  control: AutomationControl;
  disabled: boolean;
}

/** Only the settings, however the server's answer is stored. */
export function automationValues(settings: SocialDmAutomation): DmAutomationValues {
  const { ai_reply_handoff_keywords: words, ...rest } = settings;
  return { ...rest, ai_reply_handoff_keywords: words.join(', ') };
}

/** A time nobody reads (the AI answers at any hour) may have been left empty; the server still takes a time. */
const timeOrMidnight = (time: string): string => (TIME_OF_DAY_PATTERN.test(time) ? time : '00:00');

export const automationInput = (values: DmAutomationValues): SocialDmAutomation => ({
  ...values,
  ai_reply_from: timeOrMidnight(values.ai_reply_from),
  ai_reply_to: timeOrMidnight(values.ai_reply_to),
  ai_reply_prompt: values.ai_reply_basis === 'PROMPT' ? values.ai_reply_prompt.trim() : '',
  ai_reply_knowledge: values.ai_reply_knowledge.trim(),
  ai_reply_disclosure: values.ai_reply_disclosure.trim(),
  ai_reply_handoff_message: values.ai_reply_handoff_message.trim(),
  ai_reply_handoff_keywords: keywordList(values.ai_reply_handoff_keywords),
});

/** An emptied box is no number: read as 0 it would be a setting nobody chose. */
const whole = (t: Translate, { min, max }: { min: number; max: number }) =>
  z.preprocess(
    (typed) => (typed === '' ? Number.NaN : typed),
    z.coerce
      .number(t('marketing.socialSettings.wholeNumber'))
      .int(t('marketing.socialSettings.wholeNumber'))
      .min(min, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
      .max(max, t('marketing.socialSettings.numberRange', { vars: { min, max } }))
  );

const upTo = (t: Translate, max: number) => z.string().max(max, t('marketing.dmAutomation.tooLong', { vars: { max } }));

/** Two different times of day, where the AI keeps to hours; at any hour neither is read, nor shown to be put right. */
function checkHours({ ai_reply_schedule: schedule, ai_reply_from: from, ai_reply_to: to }: Pick<DmAutomationValues, 'ai_reply_schedule' | 'ai_reply_from' | 'ai_reply_to'>, ctx: z.RefinementCtx, t: Translate): void {
  if (schedule === 'ALWAYS') return;
  const refuse = (field: 'ai_reply_from' | 'ai_reply_to', message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
  const fromSet = TIME_OF_DAY_PATTERN.test(from);
  const toSet = TIME_OF_DAY_PATTERN.test(to);
  if (!fromSet) refuse('ai_reply_from', t('marketing.dmAutomation.timeInvalid'));
  if (!toSet) refuse('ai_reply_to', t('marketing.dmAutomation.timeInvalid'));
  if (fromSet && from === to) refuse('ai_reply_to', t('marketing.dmAutomation.timesDiffer'));
}

const keywords = (t: Translate) =>
  z
    .string()
    .refine((line) => keywordList(line).length <= AUTOMATION_LIMITS.keywords.max, t('marketing.socialSettings.tooManyKeywords', { vars: { max: AUTOMATION_LIMITS.keywords.max } }))
    .refine(
      (line) => keywordList(line).every((word) => word.length <= AUTOMATION_LIMITS.keywords.length),
      t('marketing.socialSettings.keywordTooLong', { vars: { max: AUTOMATION_LIMITS.keywords.length } })
    );

export const dmAutomationSchema = (t: Translate) =>
  z
    .object({
      ai_reply_enabled: z.boolean(),
      ai_reply_all_chats: z.boolean(),
      ai_reply_new_chats: z.boolean(),
      ai_reply_approval: z.boolean(),
      ai_reply_delay_seconds: whole(t, AUTOMATION_LIMITS.ai_reply_delay_seconds),
      ai_reply_schedule: z.enum(['ALWAYS', 'BETWEEN', 'OUTSIDE']),
      ai_reply_from: z.string(),
      ai_reply_to: z.string(),
      ai_reply_chat_cap: whole(t, AUTOMATION_LIMITS.ai_reply_chat_cap),
      ai_reply_account_cap: whole(t, AUTOMATION_LIMITS.ai_reply_account_cap),
      ai_reply_tone: z.enum(['FRIENDLY', 'PROFESSIONAL', 'PLAYFUL', 'CONCISE']),
      ai_reply_basis: z.enum(REPLY_BASES),
      ai_reply_prompt: z.string(),
      ai_reply_language: z.enum(REPLY_LANGUAGES),
      ai_reply_knowledge: upTo(t, AUTOMATION_LIMITS.knowledge),
      ai_reply_disclosure: upTo(t, AUTOMATION_LIMITS.disclosure),
      ai_reply_handoff_keywords: keywords(t),
      ai_reply_handoff_message: upTo(t, AUTOMATION_LIMITS.handoffMessage),
      follow_up_enabled: z.boolean(),
      follow_up_hours: whole(t, AUTOMATION_LIMITS.follow_up_hours),
      auto_sentiment: z.boolean(),
      auto_map_leads: z.boolean(),
      auto_lead_from_hot: z.boolean(),
      auto_close_days: whole(t, AUTOMATION_LIMITS.auto_close_days),
    })
    .superRefine((values, ctx) => {
      checkPrompt({ basis: values.ai_reply_basis, prompt: values.ai_reply_prompt }, ctx, t, 'ai_reply_prompt');
      checkHours(values, ctx, t);
    });

export interface DmAutomationFormProps {
  settings: SocialDmAutomation;
  /** Only a marketing manager may change Automation; everyone else reads it. */
  canEdit: boolean;
  onSubmit: (input: SocialDmAutomation) => Promise<void>;
}
