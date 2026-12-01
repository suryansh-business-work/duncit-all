import type { ResultOf } from '@graphql-typed-document-node/core';

import { toListColumns, type ListField } from '@/components/list-controls';
import type { CrmAppEmailVerificationsDocument } from '@/graphql/emailVerification';
import type { Translate } from '@/i18n/fallback';
import { EMAIL_STATUSES, EMAIL_STATUS_COPY } from './EmailStatusChip';

export type HistoryRowData = ResultOf<
  typeof CrmAppEmailVerificationsDocument
>['crmEmailVerificationsTable']['rows'][number];

/** Checked on its own, or with a file. */
export const sourceText = (t: Translate, source: string) =>
  source === 'BULK' ? t('crm.emailVerifier.sourceBulk') : t('crm.emailVerifier.sourceSingle');

/** The portal's verification history columns, as the server sorts and filters them. */
export const historyFields = (t: Translate): ListField[] => [
  { field: 'email', label: t('shell.common.email'), type: 'text' },
  {
    field: 'status',
    label: t('shell.common.status'),
    type: 'enum',
    options: EMAIL_STATUSES.map((value) => ({ value, label: t(EMAIL_STATUS_COPY[value]) })),
  },
  {
    field: 'source',
    label: t('crm.emailVerifier.source'),
    type: 'enum',
    options: ['SINGLE', 'BULK'].map((value) => ({ value, label: sourceText(t, value) })),
  },
  {
    field: 'checked_by',
    label: t('crm.emailVerifier.checkedBy'),
    type: 'text',
    sortable: false,
    filterable: false,
  },
  { field: 'created_at', label: t('crm.emailVerifier.checkedOn'), type: 'date' },
];

export const historyColumns = (t: Translate) =>
  toListColumns<HistoryRowData>(historyFields(t), { source: (row) => sourceText(t, row.source) });
