import { useMemo, type MutableRefObject } from 'react';
import { Chip, Tooltip, Typography } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { DuncitIconButton } from '@duncit/buttons';
import {
  DuncitTable,
  dateColumn,
  entityIdColumn,
  type DuncitColumn,
  type TableFetch,
} from '@duncit/table';
import {
  GRIEVANCE_STATUS_COLOR,
  GRIEVANCE_STATUS_LABEL,
  GRIEVANCE_STATUS_OPTIONS,
  type GrievanceTicket,
} from '../../graphql/grievance';
import { useTranslation } from '@duncit/shell';
import { isGrievanceOverdue } from '@duncit/utils';

interface Props {
  fetchRows: TableFetch<GrievanceTicket>;
  refetchRef: MutableRefObject<(() => void) | null>;
  /** Admin-configured date + time, so every screen reads the same clock. */
  formatDateTime: (value: Date) => string;
  onOpen: (ticket: GrievanceTicket) => void;
}

const getRowId = (g: GrievanceTicket) => g.id;

const renderSubject = (g: GrievanceTicket) => (
  <Typography variant="body2" component="span" sx={{
    fontWeight: 700
  }}>
    {g.subject}
  </Typography>
);

const renderStatus = (g: GrievanceTicket) => (
  <Chip
    size="small"
    variant={g.status === 'RECEIVED' ? 'outlined' : 'filled'}
    color={GRIEVANCE_STATUS_COLOR[g.status]}
    label={GRIEVANCE_STATUS_LABEL[g.status]}
  />
);

/** Where the grievance came from, as the column reads it. Keys rather than
 *  sentences: the enum is what the server stores, this is what a person sees.
 *  EMAIL means Mail Automation filed it from a connected mailbox — it carries
 *  no phone, because the complainant wrote in rather than filling the form. */
const SOURCE_KEY: Record<GrievanceTicket['source'], string> = {
  APP: 'legal.grievance.sourceApp',
  WEBSITE: 'legal.grievance.sourceWebsite',
  PORTAL: 'legal.grievance.sourcePortal',
  EMAIL: 'legal.grievance.sourceEmail',
};

/**
 * The grievance queue.
 *
 * Ordered newest first, and the id leads — a complainant chasing a grievance
 * quotes GRV-000123, not their own name, so that is what the search box has to
 * find first.
 */
export default function GrievanceTicketsTable({
  fetchRows,
  refetchRef,
  formatDateTime,
  onOpen,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo<DuncitColumn<GrievanceTicket>[]>(() => {
    const renderActions = (g: GrievanceTicket) => (
      <Tooltip title={t('legal.grievance.open')}>
        <DuncitIconButton size="small" aria-label={t('legal.grievance.open')} onClick={() => onOpen(g)}>
          <VisibilityIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
    );

    // Late is said in words as well as colour.
    const renderDue = (g: GrievanceTicket) => {
      const late = isGrievanceOverdue(g);
      const when = formatDateTime(new Date(g.redress_due_at));
      return (
        <Typography variant="body2" component="span" sx={{ color: late ? 'error.main' : 'inherit' }}>
          {late ? t('legal.grievance.overdueSince', { vars: { when } }) : when}
        </Typography>
      );
    };

    // Sort and filter keys are allowlisted on the server (GRIEVANCE_TABLE_CONFIG).
    return [
      entityIdColumn<GrievanceTicket>({ field: 'grievance_no', headerName: t('legal.grievance.colId') }),
      {
        field: 'subject',
        headerName: t('legal.grievance.colSubject'),
        flex: 1,
        minWidth: 220,
        type: 'text',
        cellRenderer: renderSubject,
      },
      {
        field: 'support_ticket_ref',
        headerName: t('legal.grievance.colSupportTicket'),
        minWidth: 160,
        type: 'text',
        valueGetter: (g) => g.support_ticket_ref || t('legal.grievance.noSupportTicket'),
      },
      { field: 'name', headerName: t('shell.common.name'), minWidth: 160, type: 'text' },
      { field: 'email', headerName: t('shell.common.email'), minWidth: 200, type: 'text' },
      { field: 'phone', headerName: t('shell.common.phone'), minWidth: 140, type: 'text' },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        width: 130,
        type: 'enum',
        options: GRIEVANCE_STATUS_OPTIONS,
        cellRenderer: renderStatus,
        valueGetter: (g) => GRIEVANCE_STATUS_LABEL[g.status],
      },
      {
        field: 'source',
        headerName: t('legal.grievance.colSource'),
        width: 110,
        type: 'enum',
        // Built from the same map the cell reads, so the filter and the
        // column can never name a source two different things.
        options: Object.entries(SOURCE_KEY).map(([value, key]) => ({ value, label: t(key) })),
        valueGetter: (g) => t(SOURCE_KEY[g.source]),
      },
      {
        field: 'redress_due_at',
        headerName: t('legal.grievance.decideBy'),
        type: 'text',
        minWidth: 200,
        sortable: false,
        filterable: false,
        cellRenderer: renderDue,
      },
      dateColumn<GrievanceTicket>({
        field: 'created_at',
        headerName: t('legal.grievance.colReceived'),
        hide: false,
        minWidth: 180,
        formatDate: formatDateTime,
      }),
      { field: 'actions', headerName: t('shell.common.actions'), type: 'actions', width: 90, cellRenderer: renderActions },
    ];
  }, [formatDateTime, onOpen, t]);

  return (
    <DuncitTable<GrievanceTicket>
      tableId="legal-grievance-tickets"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      emptyText={t('legal.grievance.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder="Search grievance ID, name, email or subject"
      refetchRef={refetchRef}
    />
  );
}
