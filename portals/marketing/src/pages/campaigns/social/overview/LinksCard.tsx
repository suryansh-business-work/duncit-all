import { useMemo } from 'react';
import { Link, Stack } from '@mui/material';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { KpiGrid, type Kpi } from '../../../analytics-shared/AnalyticsLayout';
import { useCampaignNumbers } from '../../rates';
import type { SocialCampaignInsights, SocialCampaignLink } from '../queries';
import { countColumn } from './figure-columns';

interface Props {
  insights: Pick<SocialCampaignInsights, 'links' | 'link_totals'>;
  /** What the revenue is in. */
  currency: string;
}

const getRowId = ({ short_link_id }: SocialCampaignLink) => short_link_id;

const renderUrl = ({ url }: SocialCampaignLink) => (
  <Link href={url} target="_blank" rel="noreferrer">
    {url}
  </Link>
);

/** What the campaign's links brought, in all and link by link: from a click to a payment. */
export default function LinksCard({ insights: { links, link_totals }, currency }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const tiles: Kpi[] = [
    { key: 'link-clicks', label: t('marketing.campaigns.post.linkClicks'), value: numbers.count(link_totals.clicks), hint: t('marketing.campaigns.post.linkClicksHint') },
    { key: 'link-people', label: t('marketing.common.people'), value: numbers.count(link_totals.people), hint: t('marketing.campaigns.social.link.peopleHint') },
    { key: 'link-conversions', label: t('marketing.campaigns.column.conversions'), value: numbers.count(link_totals.conversions), hint: t('marketing.campaigns.social.link.conversionsHint') },
    { key: 'link-revenue', label: t('marketing.campaigns.column.revenue'), value: numbers.money(link_totals.revenue, currency), hint: t('marketing.campaigns.detail.revenueHint') },
  ];
  const columns = useMemo<DuncitColumn<SocialCampaignLink>[]>(
    () => [
      { field: 'url', headerName: t('marketing.campaigns.links.url'), type: 'text', flex: 1, minWidth: 260, valueGetter: ({ url }) => url, cellRenderer: renderUrl },
      { field: 'short_url', headerName: t('marketing.shortLinks.shortLink'), type: 'text', width: 200 },
      countColumn(numbers, 'clicks', t('marketing.campaigns.detail.clicks')),
      countColumn(numbers, 'people', t('marketing.common.people')),
      countColumn(numbers, 'signups', t('marketing.campaigns.social.link.signups')),
      countColumn(numbers, 'pod_views', t('marketing.campaigns.social.link.podViews')),
      countColumn(numbers, 'checkouts', t('marketing.campaigns.social.link.checkouts')),
      countColumn(numbers, 'bookings', t('marketing.podPromo.colBookings')),
      countColumn(numbers, 'payments', t('marketing.podPromo.cardPayments')),
      { field: 'revenue', headerName: t('marketing.campaigns.column.revenue'), type: 'number', width: 130, valueGetter: ({ revenue }) => numbers.money(revenue, currency) },
      dateColumn<SocialCampaignLink>({ field: 'last_at', headerName: t('marketing.campaigns.links.lastClick'), hide: false, width: 180, formatDate: formatDateTime }),
    ],
    [currency, formatDateTime, numbers, t],
  );
  const fetchRows = useMemo(() => clientTableFetch(links, (row) => `${row.url} ${row.short_url}`, columns), [columns, links]);
  const { read_at } = link_totals;

  return (
    <SectionCard
      title={t('marketing.campaigns.tab.links')}
      subtitle={read_at ? t('marketing.campaigns.social.read.last', { vars: { time: formatDateTime(read_at) } }) : t('marketing.campaigns.social.read.never')}
    >
      <Stack spacing={2}>
        <KpiGrid tiles={tiles} />
        <DuncitTable<SocialCampaignLink>
          ariaLabel={t('marketing.campaigns.tab.links')}
          tableId="marketing-social-campaign-links"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t('marketing.campaigns.links.empty')}
          searchPlaceholder={t('marketing.campaigns.links.search')}
          defaultSort={{ field: 'clicks', dir: 'desc' }}
        />
      </Stack>
    </SectionCard>
  );
}
