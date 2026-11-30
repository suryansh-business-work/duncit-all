import { useMemo, type MutableRefObject } from 'react';
import { DuncitTable, EM_DASH, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { useDateFormat, useTranslation, type DateFormatter, type Translator } from '@duncit/app-settings';
import PersonCell from '../../../components/PersonCell';
import { MessageChip, kindLabels, kindOptions, messageOptions } from '../labels';
import type { OfferMember } from '../queries';
import MemberActions from './MemberActions';

interface ActionOptions {
  /** A read-only seat, or an ended campaign, has no row actions. */
  canAct: boolean;
  canResend: boolean;
  onRemove: (member: OfferMember) => void;
  onResend: (member: OfferMember) => void;
}

interface Props extends ActionOptions {
  fetchRows: TableFetch<OfferMember>;
  refetchRef: MutableRefObject<(() => void) | null>;
}

const getRowId = (row: OfferMember) => row.id;

const actionColumn = (t: Translator['t'], { canResend, onRemove, onResend }: ActionOptions): DuncitColumn<OfferMember> => ({
  field: 'actions',
  headerName: t('loyalty.commissionOffers.colActions'),
  minWidth: 120,
  type: 'actions',
  cellRenderer: (row) => <MemberActions row={row} canResend={canResend} onRemove={onRemove} onResend={onResend} />,
});

const buildColumns = (
  t: Translator['t'],
  formatDateTime: DateFormatter['formatDateTime'],
  actions: ActionOptions
): DuncitColumn<OfferMember>[] => {
  const memberStatus = { ACTIVE: t('loyalty.commissionOffers.memberActive'), REMOVED: t('loyalty.commissionOffers.memberRemoved') };
  return [
    {
      field: 'name',
      headerName: t('loyalty.commissionOffers.colMember'),
      flex: 1,
      minWidth: 220,
      type: 'text',
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <PersonCell name={row.name} email={row.email} id={row.user_id} />,
    },
    {
      field: 'kind',
      headerName: t('loyalty.commissionOffers.colGivenTo'),
      minWidth: 180,
      type: 'enum',
      options: kindOptions(t),
      valueGetter: (row) => (row.venue_name ? `${kindLabels(t)[row.kind]} · ${row.venue_name}` : kindLabels(t)[row.kind]),
    },
    {
      field: 'pods_used',
      headerName: t('loyalty.commissionOffers.colUsed'),
      minWidth: 120,
      type: 'number',
      valueGetter: (row) => t('loyalty.commissionOffers.usedOfLimit', { vars: { used: row.pods_used, limit: row.pods_limit } }),
    },
    {
      field: 'email_state',
      headerName: t('loyalty.commissionOffers.colEmail'),
      minWidth: 120,
      type: 'enum',
      sortable: false,
      options: messageOptions(t),
      cellRenderer: (row) => <MessageChip state={row.email_state} t={t} />,
    },
    {
      field: 'whatsapp_state',
      headerName: t('loyalty.commissionOffers.colWhatsapp'),
      minWidth: 130,
      type: 'enum',
      sortable: false,
      options: messageOptions(t),
      cellRenderer: (row) => <MessageChip state={row.whatsapp_state} t={t} />,
    },
    {
      field: 'message_error',
      headerName: t('loyalty.commissionOffers.colMessageError'),
      minWidth: 180,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.message_error || EM_DASH,
    },
    {
      field: 'status',
      headerName: t('loyalty.commissionOffers.colStatus'),
      minWidth: 120,
      type: 'enum',
      options: Object.entries(memberStatus).map(([value, label]) => ({ value, label })),
      valueGetter: (row) => memberStatus[row.status],
    },
    dateColumn<OfferMember>({ field: 'added_at', headerName: t('loyalty.commissionOffers.colAdded'), minWidth: 170, hide: false, formatDate: formatDateTime }),
    ...(actions.canAct ? [actionColumn(t, actions)] : []),
  ];
};

/** The hosts and venues on one campaign: how much each has used, and how their messages went. */
export default function MembersTable({ fetchRows, refetchRef, canAct, canResend, onRemove, onResend }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo(
    () => buildColumns(t, formatDateTime, { canAct, canResend, onRemove, onResend }),
    [t, formatDateTime, canAct, canResend, onRemove, onResend]
  );
  return (
    <DuncitTable
      tableId="loyalty-commission-offer-members"
      columns={columns}
      fetchRows={fetchRows}
      refetchRef={refetchRef}
      getRowId={getRowId}
      emptyText={t('loyalty.commissionOffers.membersEmpty')}
      defaultSort={{ field: 'added_at', dir: 'desc' }}
      defaultPageSize={10}
      searchPlaceholder={t('loyalty.commissionOffers.membersSearch')}
    />
  );
}
