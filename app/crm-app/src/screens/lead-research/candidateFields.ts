import {
  CRM_CANDIDATE_ORIGIN_KEY,
  CRM_CANDIDATE_STATUS_KEY,
  CRM_QUALIFICATION_KEY,
  crmLabelOf,
} from '@duncit/utils';

import type { ListField } from '@/components/list-controls';
import { LEAD_KINDS } from '@/features/leads/leadKinds';
import type { ListColumn } from '@/features/list-tools';
import type { Translate } from '@/i18n/fallback';
import type { CandidateRowData } from './research.types';

const optionsOf = (t: Translate, map: Readonly<Record<string, string>>) =>
  Object.entries(map).map(([value, key]) => ({ value, label: t(key) }));

/** What the server's candidate table sorts and filters (crmLeadCandidatesTable), in the portal's column order. */
export const candidateFields = (t: Translate): ListField[] => [
  { field: 'name', label: t('shell.common.name'), type: 'text', filterable: false },
  {
    field: 'lead_type',
    label: t('crm.leadResearch.leadType'),
    type: 'enum',
    options: LEAD_KINDS.map((kind) => ({ value: kind, label: t(`crmApp.kind.${kind}`) })),
  },
  { field: 'score', label: t('crm.leadQuality.columnHeader'), type: 'number' },
  {
    field: 'qualification',
    label: t('crm.leadResearch.qualification'),
    type: 'enum',
    options: optionsOf(t, CRM_QUALIFICATION_KEY),
  },
  { field: 'city', label: t('crm.common.city'), type: 'text' },
  {
    field: 'origin',
    label: t('crm.leadResearch.origin'),
    type: 'enum',
    options: optionsOf(t, CRM_CANDIDATE_ORIGIN_KEY),
    sortable: false,
  },
  {
    field: 'status',
    label: t('shell.common.status'),
    type: 'enum',
    options: optionsOf(t, CRM_CANDIDATE_STATUS_KEY),
  },
  { field: 'created_at', label: t('shell.common.created'), type: 'date' },
];

/** The queue's columns in a downloaded file, as the portal's table names them. */
export const candidateColumns = (t: Translate): ListColumn<CandidateRowData>[] => [
  { header: t('shell.common.name'), value: (row) => row.name },
  { header: t('crm.leadResearch.leadType'), value: (row) => t(`crmApp.kind.${row.lead_type}`) },
  { header: t('crm.leadQuality.columnHeader'), value: (row) => row.score },
  {
    header: t('crm.leadResearch.qualification'),
    value: (row) => crmLabelOf(t, CRM_QUALIFICATION_KEY, row.qualification),
  },
  { header: t('crm.common.city'), value: (row) => row.city },
  {
    header: t('crm.common.contacts'),
    value: (row) => [...row.phones, ...row.emails].join(', '),
  },
  { header: t('crm.leadResearch.duplicatesColumn'), value: (row) => row.duplicates.length },
  { header: t('crm.leadResearch.missingEvidence'), value: (row) => row.missing_evidence.length },
  {
    header: t('crm.leadResearch.origin'),
    value: (row) => crmLabelOf(t, CRM_CANDIDATE_ORIGIN_KEY, row.origin),
  },
  {
    header: t('shell.common.status'),
    value: (row) => crmLabelOf(t, CRM_CANDIDATE_STATUS_KEY, row.status),
  },
  { header: t('shell.common.created'), value: (row) => row.created_at },
];
