import { activeField, type ListField } from '@/components/list-controls';
import { targetLabel } from '@/features/email-templates/targets';
import type { Translate } from '@/i18n/fallback';

const TARGETS = ['VENUE', 'HOST', 'ECOMM', 'STATIC'] as const;

/** The portal's Email Templates columns, as the server sorts and filters them (crmEmailTemplatesTable). */
export const templateFields = (t: Translate): ListField[] => [
  { field: 'name', label: t('shell.common.name'), type: 'text' },
  { field: 'slug', label: t('crm.emailTemplates.slug'), type: 'text' },
  {
    field: 'target',
    label: t('crm.emailTemplates.for'),
    type: 'enum',
    options: TARGETS.map((value) => ({ value, label: targetLabel(t, value) })),
  },
  { field: 'subject', label: t('crm.common.subject'), type: 'text' },
  activeField(t),
  { field: 'updated_at', label: t('shell.common.updated'), type: 'date' },
  { field: 'created_at', label: t('shell.common.created'), type: 'date' },
];
