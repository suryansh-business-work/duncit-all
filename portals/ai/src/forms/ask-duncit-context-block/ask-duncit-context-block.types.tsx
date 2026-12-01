import { z } from 'zod';
import type { useTranslation } from '@duncit/shell';
import type { ContextBlock } from '../../pages/ask-duncit/shared/accessTypes';

type Translate = ReturnType<typeof useTranslation>['t'];

const ACCOUNT_ID = /^[a-f0-9]{24}$/i;

/** One account id per line. */
export const splitIds = (value: string): string[] => [...new Set(value.split(/[\s,]+/).filter(Boolean))];

/** One piece of custom prompt context. Limits mirror the server's (askDuncit.contextBlocks blockInput). */
export const buildAskDuncitContextBlockSchema = (t: Translate) =>
  z
    .object({
      title: z.string().trim().min(3, t('ai.askDuncit.validation.contextTitle')).max(120, t('ai.askDuncit.validation.contextTitle')),
      body: z.string().trim().min(10, t('ai.askDuncit.validation.contextBody')).max(4000, t('ai.askDuncit.validation.contextBody')),
      enabled: z.boolean(),
      priority: z.coerce.number().int(t('ai.askDuncit.validation.whole')).min(0, t('ai.askDuncit.validation.min', { vars: { min: 0 } })).max(100, t('ai.askDuncit.validation.max', { vars: { max: 100 } })),
      audience_roles: z.array(z.string()),
      user_ids: z.string().refine((value) => splitIds(value).every((id) => ACCOUNT_ID.test(id)), t('ai.askDuncit.validation.accountIds')),
      surfaces: z.array(z.string()),
      entity_types: z.array(z.string()),
      starts_at: z.date().nullable(),
      ends_at: z.date().nullable(),
    })
    .refine((values) => !values.starts_at || !values.ends_at || values.ends_at > values.starts_at, {
      path: ['ends_at'],
      message: t('ai.askDuncit.validation.endAfterStart'),
    });

export type AskDuncitContextBlockValues = z.infer<ReturnType<typeof buildAskDuncitContextBlockSchema>>;

export const askDuncitContextBlockDefaults: AskDuncitContextBlockValues = {
  title: '',
  body: '',
  enabled: true,
  priority: 0,
  audience_roles: [],
  user_ids: '',
  surfaces: [],
  entity_types: [],
  starts_at: null,
  ends_at: null,
};

const date = (value: string | null): Date | null => (value ? new Date(value) : null);

export const contextBlockValues = (block: ContextBlock): AskDuncitContextBlockValues => ({
  title: block.title,
  body: block.body,
  enabled: block.enabled,
  priority: block.priority,
  audience_roles: block.audience_roles,
  user_ids: block.user_ids.join('\n'),
  surfaces: block.surfaces,
  entity_types: block.entity_types,
  starts_at: date(block.starts_at),
  ends_at: date(block.ends_at),
});

export const contextBlockInput = (values: AskDuncitContextBlockValues) => ({
  ...values,
  user_ids: splitIds(values.user_ids),
  starts_at: values.starts_at?.toISOString() ?? null,
  ends_at: values.ends_at?.toISOString() ?? null,
});

export interface AskDuncitContextBlockFormProps {
  formId: string;
  initialValues: AskDuncitContextBlockValues;
  onSubmit: (values: AskDuncitContextBlockValues) => Promise<void>;
}
