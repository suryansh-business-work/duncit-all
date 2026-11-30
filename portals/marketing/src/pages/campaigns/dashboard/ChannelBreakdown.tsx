import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Stack, Typography } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { MetricCard } from '../../analytics-shared/AnalyticsLayout';
import BarBreakdownChart from '../../social-accounts-page/analytics/BarBreakdownChart';
import { CHANNEL_PATH, channelColor } from '../channels';
import { channelLabel, type T } from '../labels';
import { rateOf, useCampaignNumbers, type CampaignNumbers } from '../rates';
import { ChannelIcon } from '../shared/history';
import type { CampaignChannelFigures } from './queries';

type Row = CampaignChannelFigures;
type Column = DuncitColumn<Row>;

interface Props {
  rows: readonly Row[];
  currency: string;
  /** Networks, where a post is seen rather than delivered and opened. */
  posts?: boolean;
}

const getRowId = (row: Row) => row.channel;

/** A post's clicks are a share of whoever it reached. */
const asPost = (row: Row): Row => ({ ...row, click_rate: rateOf(row.clicked, row.opened) ?? 0 });

function channelColumns(t: T, numbers: CampaignNumbers, currency: string, posts: boolean): Column[] {
  const count = (field: 'campaigns' | 'sent' | 'delivered' | 'opened' | 'clicked' | 'replied' | 'failed' | 'conversions', headerName: string): Column => ({
    field,
    headerName,
    type: 'number',
    width: 120,
    valueGetter: (row) => numbers.count(row[field]),
  });
  const rate = (field: 'delivery_rate' | 'open_rate' | 'click_rate', headerName: string): Column => ({
    field,
    headerName,
    type: 'number',
    width: 120,
    valueGetter: (row) => numbers.percent(row[field]),
  });
  const money = (field: 'revenue' | 'cost', headerName: string): Column => ({
    field,
    headerName,
    type: 'number',
    width: 130,
    valueGetter: (row) => numbers.money(row[field], currency),
  });
  const messageFigures = [
    count('delivered', t('marketing.campaigns.column.delivered')),
    rate('delivery_rate', t('marketing.campaigns.dashboard.deliveryRate')),
    count('opened', t('marketing.campaigns.column.opened')),
    rate('open_rate', t('marketing.campaigns.dashboard.openRate')),
    count('clicked', t('marketing.common.clicked')),
    rate('click_rate', t('marketing.campaigns.dashboard.clickRate')),
  ];
  const postFigures = [
    count('sent', t('marketing.campaigns.post.out')),
    count('opened', t('marketing.campaigns.post.reached')),
    count('clicked', t('marketing.common.clicked')),
    rate('click_rate', t('marketing.campaigns.dashboard.clickRate')),
    count('replied', t('marketing.campaigns.post.comments')),
    count('failed', t('marketing.campaigns.column.failed')),
  ];
  return [
    {
      field: 'channel',
      headerName: t('marketing.campaigns.column.channel'),
      type: 'text',
      flex: 1,
      minWidth: 160,
      valueGetter: (row) => channelLabel(t, row.channel),
      cellRenderer: (row) => (
        <Stack direction="row" spacing={1} component="span" sx={{ alignItems: 'center' }}>
          <ChannelIcon channel={row.channel} color={channelColor(row.channel)} fontSize="small" />
          <Typography variant="body2" component="span">
            {channelLabel(t, row.channel)}
          </Typography>
        </Stack>
      ),
    },
    count('campaigns', t('shell.nav.campaigns')),
    ...(posts ? postFigures : messageFigures),
    count('conversions', t('marketing.campaigns.column.conversions')),
    money('revenue', t('marketing.campaigns.column.revenue')),
    ...(posts ? [] : [money('cost', t('marketing.campaigns.column.cost'))]),
  ];
}

/** The bars: how many it reached, and how many of them did something. */
function barsOf(t: T, rows: readonly Row[], posts: boolean) {
  const clicked = { label: t('marketing.common.clicked'), values: rows.map((row) => row.clicked) };
  const opened = rows.map((row) => row.opened);
  if (posts) return [{ label: t('marketing.campaigns.post.reached'), values: opened }, clicked];
  return [{ label: t('marketing.campaigns.column.delivered'), values: rows.map((row) => row.delivered) }, { label: t('marketing.campaigns.column.opened'), values: opened }, clicked];
}

/** What each channel, or each network, did: how many it reached and what they did, as bars and as numbers. A row opens the channel. */
export default function ChannelBreakdown({ rows, currency, posts = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const numbers = useCampaignNumbers();
  const columns = useMemo(() => channelColumns(t, numbers, currency, posts), [currency, numbers, posts, t]);
  const fetchRows = useMemo(
    () => clientTableFetch(posts ? rows.map(asPost) : rows, (row) => channelLabel(t, row.channel), columns),
    [columns, posts, rows, t],
  );
  const open = useCallback((row: Row) => navigate(CHANNEL_PATH[row.channel]), [navigate]);
  const title = posts ? t('marketing.campaigns.dashboard.byNetwork') : t('marketing.campaigns.dashboard.byChannel');

  return (
    <MetricCard title={title} help={posts ? t('marketing.campaigns.dashboard.byNetworkHelp') : t('marketing.campaigns.dashboard.byChannelHelp')}>
      {rows.length === 0 ? (
        <EmptyState compact title={t('marketing.campaigns.chart.nothingYet')} data-testid="channels-empty" />
      ) : (
        <Stack spacing={2}>
          <BarBreakdownChart
            labels={rows.map((row) => channelLabel(t, row.channel))}
            series={barsOf(t, rows, posts)}
            ariaLabel={title}
            testId={posts ? 'campaign-networks-chart' : 'campaign-channels-chart'}
          />
          <DuncitTable<Row>
            ariaLabel={title}
            tableId={posts ? 'marketing-campaign-networks' : 'marketing-campaign-channels'}
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            onRowClick={open}
            defaultPageSize={25}
          />
        </Stack>
      )}
    </MetricCard>
  );
}
