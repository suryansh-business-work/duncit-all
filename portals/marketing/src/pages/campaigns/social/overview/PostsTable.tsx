import { useMemo } from 'react';
import { Chip, Link } from '@mui/material';
import { DuncitTable, EM_DASH, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import { useCampaignNumbers } from '../../rates';
import type { SocialCampaignPostInsights } from '../queries';
import { figureColumns, withFigures, type WithFigures } from './figure-columns';
import { useFigureFormat } from './useFigureFormat';

type Row = WithFigures<SocialCampaignPostInsights>;

const getRowId = ({ post_id, account_id }: Row) => `${post_id}-${account_id}`;

/** The post where it is out, for the ones the network gave an address. */
function PostLink({ text, permalink }: Readonly<Pick<Row, 'text' | 'permalink'>>) {
  const { t } = useTranslation();
  const name = text || t('marketing.social.plannedPost');
  if (!permalink) return <>{name}</>;
  return (
    <Link href={permalink} target="_blank" rel="noreferrer">
      {name}
    </Link>
  );
}

const renderPost = ({ text, permalink }: Row) => <PostLink text={text} permalink={permalink} />;

/** Whether the network still has it; a dash until it has been asked. */
function presenceText(t: T, { deleted_at, last_seen_at }: Row): string {
  if (deleted_at) return t('marketing.campaigns.social.deleted.gone');
  return last_seen_at ? t('marketing.campaigns.social.deleted.up') : EM_DASH;
}

const presenceColumn = (t: T): DuncitColumn<Row> => ({
  field: 'deleted_at',
  headerName: t('marketing.campaigns.social.deleted.column'),
  type: 'text',
  width: 140,
  valueGetter: (row) => presenceText(t, row),
  cellRenderer: (row) => (row.deleted_at ? <Chip size="small" color="error" label={presenceText(t, row)} /> : presenceText(t, row)),
});

/** Every post on every account it is out on, with the figures the network gave for it. */
export default function PostsTable({ posts }: Readonly<{ posts: readonly SocialCampaignPostInsights[] }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const format = useFigureFormat();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const rows = useMemo(() => posts.map(withFigures), [posts]);
  const columns = useMemo<DuncitColumn<Row>[]>(
    () => [
      { field: 'text', headerName: t('marketing.social.colPost'), type: 'text', flex: 1, minWidth: 260, cellRenderer: renderPost },
      { field: 'account_name', headerName: t('marketing.social.colAccount'), type: 'text', width: 160 },
      presenceColumn(t),
      dateColumn<Row>({ field: 'published_at', headerName: t('marketing.social.colPublished'), hide: false, width: 180, formatDate: formatDateTime }),
      ...figureColumns(t, format, rows),
      {
        field: 'engagement_rate',
        headerName: t('marketing.social.colEngagementRate'),
        type: 'number',
        width: 150,
        valueGetter: ({ engagement_rate }) => numbers.percent(engagement_rate === null ? null : engagement_rate / 100),
      },
    ],
    [format, formatDateTime, numbers, rows, t],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => `${row.text} ${row.account_name}`, columns), [columns, rows]);
  const title = t('marketing.social.tabPosts');

  return (
    <SectionCard title={title}>
      <DuncitTable<Row>
        ariaLabel={title}
        tableId="marketing-social-campaign-posts"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        searchPlaceholder={t('marketing.social.searchPosts')}
        defaultSort={{ field: 'published_at', dir: 'desc' }}
      />
    </SectionCard>
  );
}
