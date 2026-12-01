import { Stack, Typography } from '@mui/material';
import { EM_DASH, dateColumn, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { CAMPAIGN_CHANNELS, CAMPAIGN_STATES } from '@duncit/utils';
import { isShownChannel, isSocialChannel, type CampaignChannel } from '../channels';
import { audienceKindLabel, channelLabel, listKindLabel, stateLabel, type T } from '../labels';
import type { CampaignRow } from '../queries';
import { clickRate, openRate, type CampaignNumbers } from '../rates';
import { StateChip } from '../shared/history';
import DeletedChip from '../social/deleted/DeletedChip';

type Column = DuncitColumn<CampaignRow>;

/** A value over a quieter line under it. */
function TwoLines({ main, under, strong = false }: Readonly<{ main: string; under: string; strong?: boolean }>) {
  return (
    <Stack component="span" sx={{ lineHeight: 1.3, minWidth: 0 }}>
      <Typography variant="body2" component="span" noWrap sx={strong ? { fontWeight: 'fontWeightBold' } : undefined}>
        {main}
      </Typography>
      {under && (
        <Typography variant="caption" component="span" noWrap sx={{ color: 'text.secondary' }}>
          {under}
        </Typography>
      )}
    </Stack>
  );
}

/** Who a campaign goes to, and what kind of list that is. */
export function audienceText(t: T, { kind, name, list_kind }: CampaignRow['audience']): { main: string; under: string } {
  const what = audienceKindLabel(t, kind);
  if (!name) return { main: what, under: '' };
  return { main: name, under: list_kind ? listKindLabel(t, list_kind) : what };
}

const nameColumn = (t: T): Column => ({
  field: 'name',
  headerName: t('marketing.campaigns.column.name'),
  type: 'text',
  flex: 1,
  minWidth: 220,
  valueGetter: (row) => row.name,
  cellRenderer: (row) => <TwoLines strong main={row.name} under={row.description} />,
});

const channelColumn = (t: T): Column => ({
  field: 'channel',
  headerName: t('marketing.campaigns.column.channel'),
  type: 'enum',
  width: 140,
  options: CAMPAIGN_CHANNELS.map((value) => ({ value, label: channelLabel(t, value) })),
  valueGetter: (row) => channelLabel(t, row.channel),
});

const stateColumn = (t: T, withPosts: boolean): Column => ({
  field: 'state',
  headerName: t('shell.common.status'),
  type: 'enum',
  // Posts that were taken down are told beside it.
  width: withPosts ? 260 : 130,
  options: CAMPAIGN_STATES.map((value) => ({ value, label: stateLabel(t, value) })),
  valueGetter: (row) => stateLabel(t, row.state),
  cellRenderer: (row) => (
    <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <StateChip state={row.state} />
      <DeletedChip campaign={row} />
    </Stack>
  ),
});

const audienceColumn = (t: T): Column => ({
  field: 'audience',
  headerName: t('marketing.common.audience'),
  type: 'text',
  minWidth: 180,
  valueGetter: (row) => audienceText(t, row.audience).main,
  cellRenderer: (row) => <TwoLines {...audienceText(t, row.audience)} />,
});

type Figure = 'reachable' | 'sent' | 'delivered' | 'opened' | 'replied' | 'unsubscribed' | 'skipped' | 'failed' | 'conversions';

const figureColumn = (field: Figure, headerName: string, numbers: CampaignNumbers, onServer = true): Column => ({
  field,
  headerName,
  type: 'number',
  width: 120,
  sortable: onServer,
  filterable: onServer,
  valueGetter: (row) => numbers.count(row.stats[field]),
});

/** A share of whoever it got to. Sorted and filtered by how many people that is. */
const shareColumn = (field: 'opened' | 'clicked', headerName: string, numbers: CampaignNumbers, rate: (row: CampaignRow) => number | null): Column => ({
  field,
  headerName,
  type: 'number',
  width: 120,
  valueGetter: (row) => numbers.percent(rate(row)),
  cellRenderer: (row) => <TwoLines main={numbers.percent(rate(row))} under={numbers.count(row.stats[field])} />,
});

/** What a message came to. */
const messageColumns = (t: T, numbers: CampaignNumbers): Column[] => [
  figureColumn('reachable', t('marketing.campaigns.column.reach'), numbers),
  figureColumn('sent', t('marketing.common.sent'), numbers),
  figureColumn('delivered', t('marketing.campaigns.column.delivered'), numbers),
  shareColumn('opened', t('marketing.campaigns.column.opened'), numbers, openRate),
  shareColumn('clicked', t('marketing.common.clicked'), numbers, clickRate),
  figureColumn('unsubscribed', t('marketing.campaigns.column.unsubscribed'), numbers),
  figureColumn('skipped', t('marketing.campaigns.column.skipped'), numbers, false),
  figureColumn('failed', t('marketing.campaigns.column.failed'), numbers, false),
];

/** What posts came to. */
const postColumns = (t: T, numbers: CampaignNumbers): Column[] => [
  figureColumn('reachable', t('marketing.campaigns.post.followers'), numbers),
  figureColumn('sent', t('marketing.campaigns.post.out'), numbers),
  figureColumn('opened', t('marketing.campaigns.post.reached'), numbers),
  shareColumn('clicked', t('marketing.common.clicked'), numbers, clickRate),
  figureColumn('replied', t('marketing.campaigns.post.comments'), numbers, false),
  figureColumn('failed', t('marketing.campaigns.column.failed'), numbers, false),
];

const costColumn = (t: T, numbers: CampaignNumbers): Column => ({
  field: 'cost',
  headerName: t('marketing.campaigns.column.cost'),
  type: 'number',
  width: 120,
  valueGetter: ({ stats }) => numbers.money(stats.cost, stats.currency),
});

/** What is shown has an end, and until when is as good a question as when. */
const endsColumn = (t: T, formatDateTime: Args['formatDateTime']): Column =>
  dateColumn<CampaignRow>({ field: 'ends_at', headerName: t('marketing.campaigns.detail.ends'), hide: false, width: 170, sortable: false, filterable: false, formatDate: formatDateTime });

interface Args {
  t: T;
  numbers: CampaignNumbers;
  formatDateTime: (value: Date | string) => string;
  channels: readonly CampaignChannel[];
  /** The row's actions; an empty list shows no menu. */
  actions: (row: CampaignRow) => RowMenuItem[];
}

/** Fields are the server's own sort and filter keys; one it does not keep says so. */
export function campaignColumns({ t, numbers, formatDateTime, channels, actions }: Readonly<Args>): Column[] {
  const several = channels.length > 1;
  return [
    nameColumn(t),
    ...(several ? [channelColumn(t)] : []),
    stateColumn(t, channels.some(isSocialChannel)),
    audienceColumn(t),
    ...(channels.every(isSocialChannel) ? postColumns(t, numbers) : messageColumns(t, numbers)),
    figureColumn('conversions', t('marketing.campaigns.column.conversions'), numbers),
    ...(channels.includes('WHATSAPP') ? [costColumn(t, numbers)] : []),
    ...(channels.every(isShownChannel) ? [endsColumn(t, formatDateTime)] : []),
    dateColumn<CampaignRow>({ field: 'scheduled_at', headerName: t('marketing.campaigns.column.scheduled'), hide: false, width: 170, formatDate: formatDateTime }),
    dateColumn<CampaignRow>({ field: 'sent_at', headerName: t('marketing.campaigns.column.finished'), hide: false, width: 170, formatDate: formatDateTime }),
    dateColumn<CampaignRow>({ width: 170, formatDate: formatDateTime }),
    {
      field: 'created_by',
      headerName: t('marketing.campaigns.column.createdBy'),
      type: 'text',
      width: 160,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.created_by || EM_DASH,
    },
    rowMenuColumn<CampaignRow>({ ariaLabel: (row) => t('marketing.campaigns.actionsFor', { vars: { name: row.name } }), items: actions }),
  ];
}
