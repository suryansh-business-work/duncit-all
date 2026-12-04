import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import ProductFilterBar from '../../product/ProductFilterBar';
import { useProductFilter } from '../../product/useProductFilter';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import { useClickstreamExport } from '../common/useClickstreamExport';
import { CLICKSTREAM_COPY } from '../copy';
import BulkDeleteTab from './BulkDeleteTab';
import DataTypesTab from './DataTypesTab';
import { ExportForm, toExportFilter } from './export-form';
import QuotasTab from './QuotasTab';
import RetentionPolicyTab from './RetentionPolicyTab';
import StorageTab from './StorageTab';

function ExportTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { start, dialog } = useClickstreamExport();
  return (
    <SectionCard title={t('analytics.clickstream.data.tabExport')} subtitle={t('analytics.clickstream.export.subtitle')}>
      <Stack spacing={2}>
        <ExportForm onExport={(values) => start(toExportFilter(filter, values), values.format, values.limit)} />
        {dialog}
      </Stack>
    </SectionCard>
  );
}

/** Analytics › Clickstream & Behaviour › Data Management — what is stored, deleting it, exporting it, and how long it stays. */
export default function ClickstreamDataPage() {
  const { period, setPeriod, filter } = useProductFilter();
  const tabs: ClickstreamTab[] = [
    { value: 'storage', label: 'analytics.clickstream.data.tabStorage', permissions: ['clickstream.analytics.global.view'], render: () => <StorageTab /> },
    { value: 'types', label: 'analytics.clickstream.data.tabTypes', permissions: ['clickstream.delete.preview'], render: () => <DataTypesTab /> },
    {
      value: 'delete',
      label: 'analytics.clickstream.data.tabDelete',
      permissions: ['clickstream.delete.preview'],
      render: (access) => <BulkDeleteTab canExecute={access.can('clickstream.delete.execute')} />,
    },
    { value: 'export', label: 'analytics.clickstream.data.tabExport', permissions: ['clickstream.export'], render: () => <ExportTab filter={filter} /> },
    {
      value: 'quotas',
      label: 'analytics.clickstream.data.tabQuotas',
      permissions: ['clickstream.analytics.global.view'],
      render: (access) => <QuotasTab canManage={access.can('clickstream.storage.manage')} />,
    },
    {
      value: 'retention',
      label: 'analytics.clickstream.data.tabRetention',
      permissions: ['clickstream.analytics.global.view'],
      render: (access) => <RetentionPolicyTab canManage={access.can('clickstream.retention.manage')} />,
    },
  ];
  return (
    <ClickstreamPage
      id="clickstream-data-page"
      copy={CLICKSTREAM_COPY.data}
      tabs={tabs}
      actions={<ProductFilterBar value={period} onChange={setPeriod} />}
    />
  );
}
