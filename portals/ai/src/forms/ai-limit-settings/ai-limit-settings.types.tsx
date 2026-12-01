import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import { zodRules } from '@duncit/forms';
import type { LimitSettings } from '../../pages/limits/queries';
import { AI_LIMIT_BOUNDS } from '../ai-limit';

type Translate = ReturnType<typeof useTranslation>['t'];

const MAX_ADDRESSES = 20;
const address = zodRules.email();

/** Addresses typed in one box, split on commas, spaces and new lines. */
export const splitAddresses = (value: string): string[] => value.split(/[\s,;]+/).filter(Boolean);

const usd = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, t('ai.limits.validation.required'))
    .refine((value) => Number.isFinite(Number(value)), t('ai.limits.validation.number'))
    .refine((value) => !(Number(value) < 0), t('ai.limits.validation.min', { vars: { min: 0 } }))
    .refine((value) => !(Number(value) > AI_LIMIT_BOUNDS.maxUsd), t('ai.limits.validation.max', { vars: { max: AI_LIMIT_BOUNDS.maxUsd } }));

export const buildAiLimitSettingsSchema = (t: Translate) =>
  z.object({
    enabled: z.boolean(),
    period: z.enum(['DAY', 'WEEK', 'MONTH']),
    default_user_usd: usd(t),
    default_user_limit_tokens: z
      .string()
      .trim()
      .refine((value) => value === '' || Number.isInteger(Number(value)), t('ai.limits.validation.whole'))
      .refine((value) => value === '' || !(Number(value) < 1), t('ai.limits.validation.min', { vars: { min: 1 } }))
      .refine((value) => !(Number(value) > AI_LIMIT_BOUNDS.maxTokens), t('ai.limits.validation.max', { vars: { max: AI_LIMIT_BOUNDS.maxTokens } })),
    default_channel_usd: usd(t),
    exempt_tasks: z.array(z.string()),
    email_admins: z.boolean(),
    email_users: z.boolean(),
    alert_emails: z
      .string()
      .refine((value) => splitAddresses(value).every((typed) => address.safeParse(typed).success), t('ai.limits.validation.email'))
      .refine((value) => splitAddresses(value).length <= MAX_ADDRESSES, t('ai.limits.validation.emailMax', { vars: { max: MAX_ADDRESSES } })),
  });

export type AiLimitSettingsValues = z.infer<ReturnType<typeof buildAiLimitSettingsSchema>>;

export const aiLimitSettingsInitial = (settings: LimitSettings): AiLimitSettingsValues => ({
  enabled: settings.enabled,
  period: settings.period,
  default_user_usd: String(settings.default_user_usd),
  default_user_limit_tokens: settings.default_user_limit_tokens === null ? '' : String(settings.default_user_limit_tokens),
  default_channel_usd: String(settings.default_channel_usd),
  exempt_tasks: settings.exempt_tasks,
  email_admins: settings.email_admins,
  email_users: settings.email_users,
  alert_emails: settings.alert_emails.join(', '),
});

/** The form's values as the API takes them. */
export const toSettingsInput = (values: AiLimitSettingsValues) => ({
  ...values,
  default_user_usd: Number(values.default_user_usd),
  default_user_limit_tokens: values.default_user_limit_tokens === '' ? null : Number(values.default_user_limit_tokens),
  default_channel_usd: Number(values.default_channel_usd),
  alert_emails: splitAddresses(values.alert_emails),
});

export type AiLimitSettingsInput = ReturnType<typeof toSettingsInput>;

export interface AiLimitSettingsFormProps {
  settings: LimitSettings;
  features: ReadonlyArray<{ key: string; label: string; module: string }>;
  submitting: boolean;
  onSubmit: (input: AiLimitSettingsInput) => Promise<void>;
}
