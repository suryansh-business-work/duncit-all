import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { campaignPath, type CampaignChannel } from '../channels';
import { actionLabel } from '../labels';
import { CAMPAIGNS_TABLE, type CampaignRow } from '../queries';
import { useCampaignNumbers } from '../rates';
import { ACTION_ICONS, offeredActions, useCampaignActions } from '../shared/useCampaignActions';
import { campaignColumns } from './campaign-columns';

interface Props {
  /** The grid's accessible name. */
  title: string;
  /** What the layout a reader saves is kept under. */
  tableId: string;
  channels: readonly CampaignChannel[];
  /** Only the ones sent to this saved audience. */
  listId?: string;
  /** Only the social ones with a post deleted on the network that nobody has marked as seen. */
  deletedOnly?: boolean;
  emptyText: string;
  toolbarActions?: ReactNode;
  /** Told when something was done to a row, so figures above it can be read again. */
  onChanged?: () => void;
}

const getRowId = (row: CampaignRow) => row.id;

/** Campaigns, with what each came to. A row opens its page; what can be done with it is in its menu. */
export default function CampaignTable({ title, tableId, channels, listId, deletedOnly = false, emptyText, toolbarActions, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const refetchRef = useRef<(() => void) | null>(null);
  const asked = channels.join(',');

  const fetchRows = useApolloTableFetch<CampaignRow>(
    client,
    CAMPAIGNS_TABLE,
    'campaignsTable',
    { extraVariables: { channels, list_id: listId ?? null, deleted_only: deletedOnly } },
    [asked, listId, deletedOnly],
  );
  const { run } = useCampaignActions(
    useCallback(() => {
      refetchRef.current?.();
      onChanged?.();
    }, [onChanged]),
  );

  const columns = useMemo(
    () =>
      campaignColumns({
        t,
        numbers,
        formatDateTime,
        channels: asked.split(',') as CampaignChannel[],
        actions: (row) =>
          offeredActions(row).map((action) => ({
            key: action,
            label: actionLabel(t, action, row.channel),
            icon: ACTION_ICONS[action],
            destructive: action === 'DELETE' || action === 'CANCEL',
            onClick: () => run(action, row),
          })),
      }),
    [asked, formatDateTime, numbers, run, t],
  );

  return (
    <DuncitTable<CampaignRow>
      ariaLabel={title}
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={(row) => navigate(campaignPath(row.channel, row.id))}
      refetchRef={refetchRef}
      toolbarActions={toolbarActions}
      emptyText={emptyText}
      searchPlaceholder={t('marketing.campaigns.search')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
    />
  );
}
