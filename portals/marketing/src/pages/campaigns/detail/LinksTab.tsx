import { useMemo } from 'react';
import { Link } from '@mui/material';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { linkKindLabel } from '../labels';
import type { CampaignLink } from '../queries';
import { useCampaignNumbers } from '../rates';

const getRowId = (row: CampaignLink) => String(row.index);

const renderUrl = ({ url }: CampaignLink) => (
  <Link href={url} target="_blank" rel="noreferrer">
    {url}
  </Link>
);

/** Every link a campaign carried, with how often each was followed and by how many people. */
export default function LinksTab({ links }: Readonly<{ links: readonly CampaignLink[] }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const columns = useMemo<DuncitColumn<CampaignLink>[]>(
    () => [
      { field: 'url', headerName: t('marketing.campaigns.links.url'), type: 'text', flex: 1, minWidth: 260, valueGetter: (row) => row.url, cellRenderer: renderUrl },
      { field: 'kind', headerName: t('marketing.campaigns.links.kind'), type: 'text', width: 150, valueGetter: (row) => linkKindLabel(t, row.kind) },
      { field: 'clicks', headerName: t('marketing.campaigns.detail.clicks'), type: 'number', width: 120, valueGetter: (row) => numbers.count(row.clicks) },
      { field: 'people', headerName: t('marketing.common.people'), type: 'number', width: 120, valueGetter: (row) => numbers.count(row.people) },
      dateColumn<CampaignLink>({ field: 'last_at', headerName: t('marketing.campaigns.links.lastClick'), hide: false, width: 180, formatDate: formatDateTime }),
    ],
    [formatDateTime, numbers, t],
  );
  // A new identity asks the table to read again: only when the links themselves are new.
  const fetchRows = useMemo(() => clientTableFetch(links, (row) => row.url, columns), [columns, links]);

  return (
    <DuncitTable<CampaignLink>
      ariaLabel={t('marketing.campaigns.tab.links')}
      tableId="marketing-campaign-links"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.campaigns.links.empty')}
      searchPlaceholder={t('marketing.campaigns.links.search')}
      defaultSort={{ field: 'clicks', dir: 'desc' }}
    />
  );
}
