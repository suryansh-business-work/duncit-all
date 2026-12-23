import { useMemo, useState, type MutableRefObject } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import EditNoteIcon from '@mui/icons-material/EditNote';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { PLAN_REQUEST_STATUSES, REQUESTABLE_PLANS, planNameLabels, planRequestStatusLabels } from './labels';
import { PlanRequestStatusForm, type PlanRequestStatusFormValues } from './plan-request-status';
import { SET_VENUE_PLAN_REQUEST_STATUS, VENUE_PLAN_REQUESTS_TABLE, type PlanRequestRow } from './queries';

interface Props {
  refetchRef: MutableRefObject<(() => void) | null>;
  /** Called after a request moves, so the counts above the table follow. */
  onChanged: () => void;
}

const getRowId = (row: PlanRequestRow) => row.id;

/** Every "Contact for purchase" request from duncit.com, paged and searched on the server. */
export default function PlanRequestsTable({ refetchRef, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat();
  const fetchRows = useApolloTableFetch<PlanRequestRow>(client, VENUE_PLAN_REQUESTS_TABLE, 'venuePlanRequestsTable');
  const [setStatus, { loading: saving }] = useMutation(SET_VENUE_PLAN_REQUEST_STATUS);
  const [editing, setEditing] = useState<PlanRequestRow | null>(null);
  // Stable while one request is open, so the dialog does not reset what is being typed.
  const initial = useMemo<PlanRequestStatusFormValues>(
    () => ({ status: editing?.status ?? 'NEW', note: editing?.note ?? '' }),
    [editing]
  );

  const save = async (values: PlanRequestStatusFormValues) => {
    if (!editing) return;
    try {
      await setStatus({ variables: { input: { id: editing.id, status: values.status, note: values.note } } });
      notifySuccess(t('venuePlanRequests.console.saved'));
      setEditing(null);
      refetchRef.current?.();
      onChanged();
    } catch (err: unknown) {
      const reason = parseApiError(err);
      notifyError(reason);
      logs.portal.venues.warn('venuePlanRequests', 'setStatus', { msg: 'Plan request status change failed', reason });
    }
  };

  const columns = useMemo<DuncitColumn<PlanRequestRow>[]>(() => {
    const statusLabels = planRequestStatusLabels(t);
    const planLabels = planNameLabels(t);
    return [
      {
        field: 'created_at',
        headerName: t('venuePlanRequests.console.columns.created'),
        type: 'date',
        minWidth: 190,
        valueGetter: (row) => formatDateTime(row.created_at),
      },
      {
        field: 'plan',
        headerName: t('venuePlanRequests.console.columns.plan'),
        type: 'enum',
        options: REQUESTABLE_PLANS.map((plan) => ({ value: plan, label: planLabels[plan] })),
        minWidth: 150,
        valueGetter: (row) => planLabels[row.plan],
      },
      { field: 'name', headerName: t('venuePlanRequests.console.columns.name'), type: 'text', filterable: false, minWidth: 180 },
      { field: 'email', headerName: t('venuePlanRequests.console.columns.email'), type: 'text', filterable: false, minWidth: 220 },
      {
        field: 'phone_number',
        headerName: t('venuePlanRequests.console.columns.phone'),
        type: 'text',
        filterable: false,
        minWidth: 150,
        valueGetter: (row) => `${row.phone_extension} ${row.phone_number}`,
      },
      {
        field: 'description',
        headerName: t('venuePlanRequests.console.columns.description'),
        type: 'text',
        filterable: false,
        sortable: false,
        flex: 1,
        minWidth: 280,
      },
      {
        field: 'status',
        headerName: t('venuePlanRequests.console.columns.status'),
        type: 'enum',
        options: PLAN_REQUEST_STATUSES.map((status) => ({ value: status, label: statusLabels[status] })),
        minWidth: 150,
        valueGetter: (row) => statusLabels[row.status],
      },
      {
        field: 'note',
        headerName: t('venuePlanRequests.console.columns.note'),
        type: 'text',
        filterable: false,
        sortable: false,
        minWidth: 200,
      },
      {
        field: 'actions',
        headerName: t('venuePlanRequests.console.columns.actions'),
        type: 'actions',
        width: 130,
        cellRenderer: (row) => (
          <DuncitButton
            size="small"
            startIcon={<EditNoteIcon />}
            onClick={() => setEditing(row)}
            aria-label={t('venuePlanRequests.console.updateLabel', { vars: { name: row.name } })}
          >
            {t('venuePlanRequests.console.update')}
          </DuncitButton>
        ),
      },
    ];
  }, [formatDateTime, t]);

  return (
    <>
      <DuncitTable<PlanRequestRow>
        ariaLabel={t('venuePlanRequests.console.pageTitle')}
        tableId="venues-plan-requests"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('venuePlanRequests.console.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('venuePlanRequests.console.search')}
        refetchRef={refetchRef}
      />
      <PlanRequestStatusForm
        name={editing?.name ?? null}
        initial={initial}
        submitting={saving}
        onClose={() => setEditing(null)}
        onSubmit={save}
      />
    </>
  );
}
