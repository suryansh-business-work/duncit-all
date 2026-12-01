import { CRM_CANDIDATE_STATUS_KEY, type TableFilterValue } from '@duncit/utils';

import { FilterChips } from '@/components/mobile/FilterChips';
import { useTranslation } from '@/hooks/useTranslation';

const ALL = 'all';

interface Props {
  filters: readonly TableFilterValue[];
  onChange: (filters: readonly TableFilterValue[]) => void;
}

/** One tap for the filter used most: the queue's status. It is the same filter the Filters sheet holds. */
export function QueueStatusChips({ filters, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const picked = filters.find((filter) => filter.field === 'status')?.values ?? [];
  const value = picked.length === 1 ? picked[0] : null;
  const others = filters.filter((filter) => filter.field !== 'status');
  return (
    <FilterChips<string>
      label={t('shell.common.status')}
      options={[
        { key: ALL, label: t('crmApp.leads.all') },
        ...Object.entries(CRM_CANDIDATE_STATUS_KEY).map(([key, labelKey]) => ({
          key,
          label: t(labelKey),
        })),
      ]}
      // Several picked in the sheet: no single chip says it, the filter chips above do.
      value={picked.length === 0 ? ALL : (value ?? '')}
      onChange={(key) =>
        onChange(key === ALL ? others : [...others, { field: 'status', op: 'in', values: [key] }])
      }
      testID="queue-status"
    />
  );
}
