import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { STATUS_COLORS, STATUS_LABEL } from '../../../social-accounts-page/copy';
import { useCampaignNumbers } from '../../rates';
import type { SocialCampaignAccount } from '../queries';
import { countColumn, figureColumns, withFigures, type WithFigures } from './figure-columns';
import { useFigureFormat } from './useFigureFormat';

type Row = WithFigures<SocialCampaignAccount>;

const getRowId = ({ account_id }: Row) => account_id;

/** How the account is now, or that it is not connected any more. */
function AccountStatus({ status }: Readonly<Pick<Row, 'status'>>) {
  const { t } = useTranslation();
  if (!status) return <>{t('marketing.campaigns.social.account.gone')}</>;
  return <StatusChip status={status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[status])} />;
}

const renderStatus = ({ status }: Row) => <AccountStatus status={status} />;

/** The accounts it went out on: their followers then and now, and what each account itself did since. */
export default function AccountsTable({ accounts }: Readonly<{ accounts: readonly SocialCampaignAccount[] }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const format = useFigureFormat();
  const rows = useMemo(() => accounts.map(withFigures), [accounts]);
  const columns = useMemo<DuncitColumn<Row>[]>(
    () => [
      { field: 'name', headerName: t('marketing.social.colAccount'), type: 'text', flex: 1, minWidth: 200, valueGetter: ({ name, handle }) => [name, handle].filter(Boolean).join(' · ') },
      { field: 'status', headerName: t('shell.common.status'), type: 'text', width: 170, cellRenderer: renderStatus },
      countColumn<Row>(numbers, 'followers', t('marketing.campaigns.post.followers')),
      countColumn<Row>(numbers, 'followers_at_launch', t('marketing.campaigns.social.account.atLaunch')),
      countColumn<Row>(numbers, 'followers_gained', t('marketing.campaigns.social.account.gained')),
      ...figureColumns(t, format, rows),
    ],
    [format, numbers, rows, t],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, (row) => `${row.name} ${row.handle}`, columns), [columns, rows]);
  const title = t('marketing.social.tabAccounts');

  return (
    <SectionCard title={title} subtitle={t('marketing.campaigns.social.account.text')}>
      <DuncitTable<Row> ariaLabel={title} tableId="marketing-social-campaign-accounts" columns={columns} fetchRows={fetchRows} getRowId={getRowId} />
    </SectionCard>
  );
}
