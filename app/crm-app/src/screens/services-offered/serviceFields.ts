import { CRM_SERVICE_TARGETS, crmServiceTargetLabelKeys } from '@duncit/utils';

import { activeField, activeText, type ListField } from '@/components/list-controls';
import type { ListColumn } from '@/features/list-tools';
import type { ServiceOfferedRow } from '@/features/services-offered/serviceOffered';
import type { Translate } from '@/i18n/fallback';

/** The portal's Services Offered columns, as the server sorts and filters them (crmServicesOfferedTable). */
export const serviceFields = (t: Translate): ListField[] => [
  { field: 'title', label: t('shell.common.title'), type: 'text' },
  // The category names are read per row: the server matches on them but has nothing to order by.
  {
    field: 'super_category_name',
    label: t('crm.common.superCategory'),
    type: 'text',
    sortable: false,
  },
  { field: 'category_name', label: t('crm.common.category'), type: 'text', sortable: false },
  { field: 'sub_category_name', label: t('crm.common.subCategory'), type: 'text', sortable: false },
  ...CRM_SERVICE_TARGETS.map(({ flag, labelKey }): ListField => ({
    field: flag,
    label: t('crm.data.forLeadType', { vars: { type: t(labelKey) } }),
    type: 'boolean',
  })),
  activeField(t),
  { field: 'sort_order', label: t('crm.data.sort'), type: 'number' },
  { field: 'created_at', label: t('shell.common.created'), type: 'date' },
];

/** The table's columns in a downloaded file, "Applies to" in one cell as the portal's has it. */
export const serviceColumns = (t: Translate): ListColumn<ServiceOfferedRow>[] => [
  { header: t('shell.common.title'), value: (row) => row.title },
  { header: t('crm.common.superCategory'), value: (row) => row.super_category_name },
  { header: t('crm.common.category'), value: (row) => row.category_name },
  { header: t('crm.common.subCategory'), value: (row) => row.sub_category_name },
  {
    header: t('crm.common.appliesTo'),
    value: (row) =>
      crmServiceTargetLabelKeys(row)
        .map((key) => t(key))
        .join(', '),
  },
  { header: t('shell.common.status'), value: (row) => activeText(t, row.is_active) },
  { header: t('crm.data.sort'), value: (row) => row.sort_order },
  { header: t('shell.common.created'), value: (row) => row.created_at },
];
