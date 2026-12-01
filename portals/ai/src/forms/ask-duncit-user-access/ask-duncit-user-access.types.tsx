import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import { ACCESS_LEVELS, type UserRow } from '../../pages/ask-duncit/shared/accessTypes';
import type { FeatureKey } from '../../pages/ask-duncit/shared/types';

type Translate = ReturnType<typeof useTranslation>['t'];

export const APPROVALS = ['ROLE', 'ALWAYS', 'RISKY'] as const;
export const AREA_MODES = ['ROLE', 'CUSTOM'] as const;

/**
 * One person's Ask Duncit access. Limits mirror the server's
 * (askDuncitUser.service overridesInput). A blank number or model means "as
 * their role says"; the switches show which features stay ON for the person.
 */
export const buildAskDuncitUserAccessSchema = (t: Translate) => {
  const limit = (min: number, max: number) =>
    z
      .string()
      .trim()
      .refine((value) => value === '' || Number.isInteger(Number(value)), t('ai.askDuncit.validation.whole'))
      .refine((value) => value === '' || Number(value) >= min, t('ai.askDuncit.validation.min', { vars: { min } }))
      .refine((value) => value === '' || Number(value) <= max, t('ai.askDuncit.validation.max', { vars: { max } }));
  return z
    .object({
      access: z.enum(ACCESS_LEVELS),
      area_mode: z.enum(AREA_MODES),
      allowed_categories: z.array(z.string()).max(60),
      approval: z.enum(APPROVALS),
      messages_per_minute: limit(1, 120),
      messages_per_day: limit(1, 10_000),
      tokens_per_day: limit(1000, 50_000_000),
      model: z.string().trim().max(80, t('ai.askDuncit.validation.modelMax')),
      disabled_features: z.array(z.string()),
      instructions: z.string().max(2000, t('ai.askDuncit.validation.userInstructionsMax')),
      note: z.string().trim().max(500, t('ai.askDuncit.validation.userNoteMax')),
      expires_at: z
        .date()
        .nullable()
        .refine((value) => value === null || value.getTime() > Date.now(), t('ai.askDuncit.validation.future')),
    })
    .refine((values) => values.area_mode === 'ROLE' || values.allowed_categories.length > 0, {
      path: ['allowed_categories'],
      message: t('ai.askDuncit.validation.areasRequired'),
    });
};

export type AskDuncitUserAccessValues = z.infer<ReturnType<typeof buildAskDuncitUserAccessSchema>>;

const text = (value: number | null): string => (value === null ? '' : String(value));
const number = (value: string): number | null => (value.trim() === '' ? null : Number(value));

const approvalOf = (value: boolean | null): AskDuncitUserAccessValues['approval'] => {
  if (value === null) return 'ROLE';
  return value ? 'ALWAYS' : 'RISKY';
};

/** What is stored, as the form shows it. An end already past is not offered again. */
export function userAccessValues(user: UserRow, now = Date.now()): AskDuncitUserAccessValues {
  const ends = user.expires_at ? new Date(user.expires_at) : null;
  return {
    access: user.access,
    area_mode: user.allowed_categories === null ? 'ROLE' : 'CUSTOM',
    allowed_categories: user.allowed_categories ?? [],
    approval: approvalOf(user.approve_all_writes),
    messages_per_minute: text(user.messages_per_minute),
    messages_per_day: text(user.messages_per_day),
    tokens_per_day: text(user.tokens_per_day),
    model: user.model,
    disabled_features: user.disabled_features,
    instructions: user.instructions,
    note: user.note,
    expires_at: ends && ends.getTime() > now ? ends : null,
  };
}

const APPROVAL_VALUE = { ROLE: null, ALWAYS: true, RISKY: false } as const;

/** The form, as the server takes it. */
export const userAccessInput = (values: AskDuncitUserAccessValues) => ({
  access: values.access,
  allowed_categories: values.area_mode === 'ROLE' ? null : values.allowed_categories,
  approve_all_writes: APPROVAL_VALUE[values.approval],
  messages_per_minute: number(values.messages_per_minute),
  messages_per_day: number(values.messages_per_day),
  tokens_per_day: number(values.tokens_per_day),
  model: values.model,
  disabled_features: values.disabled_features,
  instructions: values.instructions,
  note: values.note,
  expires_at: values.expires_at ? values.expires_at.toISOString() : null,
});

export interface AskDuncitUserAccessFormProps {
  initialValues: AskDuncitUserAccessValues;
  categories: ReadonlyArray<{ key: string; label: string }>;
  featureLabels: ReadonlyArray<{ key: FeatureKey; label: string }>;
  disabled: boolean;
  submitting: boolean;
  onSubmit: (values: AskDuncitUserAccessValues) => Promise<void>;
  onReset: () => void;
}
