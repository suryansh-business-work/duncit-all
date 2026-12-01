import { EM_DASH, dateColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { networkColumn } from '../../../inbox-page/inboxColumnKit';
import { STATE_COLORS, STATE_LABEL, SOURCE_LABEL, REACH_LABEL, nameOf, optionsOf } from '../copy';
import type { SocialFollower, SocialFollowerAccount, SocialFollowerSource, SocialFollowerState } from '../queries';
import { PersonCell, ReachCell } from './FollowerCells';

const STATES: readonly SocialFollowerState[] = ['FOLLOWING', 'LEFT'];
const SOURCES: readonly SocialFollowerSource[] = ['NETWORK', 'CHAT', 'FILE'];

interface Args {
  accounts: readonly SocialFollowerAccount[];
  actions: DuncitColumn<SocialFollower>;
  formatNumber: (value: number) => string;
}

/** The list's columns: who, where, whether they can be messaged, how they are known, and what was sent; `actions` ends the row. */
export function getFollowerColumns({ accounts, actions, formatNumber }: Args, t: Translate): DuncitColumn<SocialFollower>[] {
  return [
    {
      field: 'name',
      headerName: t('marketing.followers.colFollower'),
      type: 'text',
      flex: 1,
      minWidth: 220,
      filterable: false,
      cellRenderer: (row) => <PersonCell person={row} />,
      valueGetter: (row) => nameOf(row, t),
    },
    // The network is chosen above the table.
    networkColumn<SocialFollower>(t, undefined, { filterable: false }),
    {
      field: 'account_id',
      headerName: t('marketing.followers.colAccount'),
      type: 'enum',
      minWidth: 160,
      sortable: false,
      options: accounts.map((account) => ({ value: account.id, label: account.name })),
      valueGetter: (row) => row.account_name,
    },
    {
      field: 'reach',
      headerName: t('marketing.followers.colReach'),
      type: 'text',
      minWidth: 220,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <ReachCell follower={row} />,
      valueGetter: (row) => t(REACH_LABEL[row.reach]),
    },
    {
      field: 'state',
      headerName: t('marketing.followers.colState'),
      type: 'enum',
      width: 120,
      sortable: false,
      options: optionsOf(STATES, STATE_LABEL, t),
      cellRenderer: (row) => <StatusChip status={row.state} colorMap={STATE_COLORS} label={t(STATE_LABEL[row.state])} />,
      valueGetter: (row) => t(STATE_LABEL[row.state]),
    },
    {
      field: 'sources',
      headerName: t('marketing.followers.colSource'),
      type: 'enum',
      width: 160,
      sortable: false,
      options: optionsOf(SOURCES, SOURCE_LABEL, t),
      valueGetter: (row) => row.sources.map((source) => t(SOURCE_LABEL[source])).join(', '),
    },
    {
      field: 'followers_count',
      headerName: t('marketing.followers.colFollowersCount'),
      type: 'number',
      width: 140,
      valueGetter: (row) => (row.followers_count === null ? EM_DASH : formatNumber(row.followers_count)),
    },
    dateColumn<SocialFollower>({ field: 'followed_at', headerName: t('marketing.followers.colFollowedAt') }),
    dateColumn<SocialFollower>({ field: 'first_seen_at', headerName: t('marketing.followers.colFirstSeen'), hide: false, width: 150 }),
    dateColumn<SocialFollower>({ field: 'last_messaged_at', headerName: t('marketing.followers.colLastMessaged'), hide: false, width: 150 }),
    { field: 'messages_sent', headerName: t('marketing.followers.colMessages'), type: 'number', width: 110, hide: true },
    { field: 'do_not_message', headerName: t('marketing.followers.colDoNotMessage'), type: 'boolean', width: 150, hide: true, sortable: false },
    actions,
  ];
}
