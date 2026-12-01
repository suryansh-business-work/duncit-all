import { CRM_QUALIFICATION_KEY, crmFormatScore, crmLabelOf, crmRoundPercent } from '@duncit/utils';

import type { ListField } from '@/components/list-controls';
import { LEAD_KINDS } from '@/features/leads/leadKinds';
import type { Translate } from '@/i18n/fallback';

/** A share as the portal prints it, to one decimal; a dash when there is nothing to share. */
export const percentText = (t: Translate, value: number | null | undefined): string =>
  typeof value === 'number'
    ? t('crm.leadQualityAnalytics.percent', { vars: { value: crmRoundPercent(value) } })
    : t('crmApp.common.dash');

export const scoreText = (t: Translate, score: number | null | undefined): string =>
  crmFormatScore(score, t('crmApp.common.dash'));

export const qualificationText = (t: Translate, value: string): string =>
  crmLabelOf(t, CRM_QUALIFICATION_KEY, value);

const leadTypeField = (t: Translate): ListField => ({
  field: 'entity_type',
  label: t('crm.leadResearch.leadType'),
  type: 'enum',
  options: LEAD_KINDS.map((kind) => ({ value: kind, label: t(`crmApp.kind.${kind}`) })),
});

const leads = (t: Translate): ListField => ({
  field: 'leads',
  label: t('crm.leadQualityAnalytics.leads'),
  type: 'number',
});

const averageScore = (t: Translate): ListField => ({
  field: 'average_score',
  label: t('crm.leadQualityAnalytics.averageScore'),
  type: 'number',
});

/** The portal's Quality Analytics tables, column for column (analyticsColumns). */
export const topLeadFields = (t: Translate): ListField[] => [
  { field: 'name', label: t('shell.common.name'), type: 'text' },
  leadTypeField(t),
  { field: 'city', label: t('crm.common.city'), type: 'text' },
  { field: 'score', label: t('crm.leadQuality.columnHeader'), type: 'number' },
  {
    field: 'qualification',
    label: t('crm.leadResearch.qualification'),
    type: 'enum',
    options: Object.entries(CRM_QUALIFICATION_KEY).map(([value, key]) => ({
      value,
      label: t(key),
    })),
  },
];

export const cityFields = (t: Translate): ListField[] => [
  { field: 'city', label: t('crm.common.city'), type: 'text' },
  leads(t),
  averageScore(t),
  { field: 'qualified', label: t('crm.leadQuality.qualified'), type: 'number' },
  {
    field: 'qualified_rate',
    label: t('crm.leadQualityAnalytics.qualifiedRate'),
    type: 'number',
    sortable: false,
    filterable: false,
  },
];

export const conversionFields = (t: Translate): ListField[] => [
  { field: 'label', label: t('crm.leadQualityAnalytics.classification'), type: 'text' },
  leads(t),
  { field: 'won', label: t('crm.leadQualityAnalytics.won'), type: 'number' },
  {
    field: 'conversion_rate',
    label: t('crm.leadQualityAnalytics.conversionRate'),
    type: 'number',
  },
];

export const missingFields = (t: Translate): ListField[] => [
  { field: 'criterion', label: t('crm.leadQualityAnalytics.criterion'), type: 'text' },
  leadTypeField(t),
  { field: 'leads', label: t('crm.leadQualityAnalytics.leadsPending'), type: 'number' },
];

/** A chart's own numbers, for the table behind it. */
export const countFields = (t: Translate, label: string): ListField[] => [
  { field: 'label', label, type: 'text' },
  { field: 'count', label: t('crm.leadQualityAnalytics.leads'), type: 'number' },
];

export const trendFields = (t: Translate): ListField[] => [
  { field: 'week', label: t('crm.leadQualityAnalytics.week'), type: 'text' },
  leads(t),
  averageScore(t),
];
