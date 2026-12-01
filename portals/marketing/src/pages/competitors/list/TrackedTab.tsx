import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import CompetitorDialog from '../competitor-form';
import { canManageCompetitors, competitorPath } from '../paths';
import { COMPETITORS_TABLE, DELETE_COMPETITOR, SYNC_COMPETITOR, UPDATE_COMPETITOR } from '../queries';
import { useAction } from '../useAction';
import { usePolling } from '../usePolling';
import type { Business, CompetitorRow, CompetitorStatus } from '../types';
import { getCompetitorColumns } from './competitorColumns';

const getRowId = (row: CompetitorRow) => row.id;

interface Props {
  business: Business;
  businesses: readonly Business[];
}

/** The competitors tracked in one business: add one, read it now, pause, archive or delete it. */
export default function TrackedTab({ business, businesses }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { user } = useUserData();
  const canManage = canManageCompetitors(user?.roles);
  const navigate = useNavigate();
  const confirm = useConfirm();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [adding, setAdding] = useState(false);
  const [reading, setReading] = useState(false);
  const { run } = useAction();
  const [sync] = useMutation(SYNC_COMPETITOR);
  const [update] = useMutation(UPDATE_COMPETITOR);
  const [remove] = useMutation(DELETE_COMPETITOR);

  const act = useCallback(
    (what: string, work: () => Promise<unknown>, done: string) => {
      const job = async () => {
        if (await run(what, work, done)) refetchRef.current?.();
      };
      fireAndForget(job(), logs.portal.marketing, 'competitors', what);
    },
    [run],
  );

  const actions = useMemo(
    () => ({
      open: (row: CompetitorRow) => navigate(competitorPath(row.id)),
      sync: (row: CompetitorRow) => act('sync', () => sync({ variables: { id: row.id } }), t('marketing.competitors.syncStarted')),
      setStatus: (row: CompetitorRow, status: CompetitorStatus) => act('status', () => update({ variables: { id: row.id, input: { status } } }), t('marketing.competitors.saved')),
      remove: (row: CompetitorRow) => {
        const ask = async () => {
          const yes = await confirm({
            title: t('marketing.competitors.list.deleteTitle', { vars: { name: row.name } }),
            message: t('marketing.competitors.list.deleteBody'),
            confirmLabel: t('marketing.competitors.delete'),
            destructive: true,
          });
          if (yes) act('delete', () => remove({ variables: { id: row.id } }), t('marketing.competitors.deleted'));
        };
        fireAndForget(ask(), logs.portal.marketing, 'competitors', 'delete');
      },
    }),
    [act, confirm, navigate, remove, sync, t, update],
  );

  // The table's own fetch reads through this, so each page also says whether one of its rows is being read now.
  const watched = useMemo(
    () => ({
      query: async (options: Parameters<typeof client.query>[0]) => {
        const answer = await client.query<{ competitorsTable: { rows: CompetitorRow[] } }>(options);
        setReading(answer.data?.competitorsTable.rows.some(({ syncing }) => syncing) ?? false);
        return answer;
      },
    }),
    [client],
  );
  const fetchRows = useApolloTableFetch<CompetitorRow>(watched, COMPETITORS_TABLE, 'competitorsTable', { extraVariables: { business_id: business.id } }, [business.id]);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const startAsking = useCallback((ms: number) => {
    timer.current = setInterval(() => refetchRef.current?.(), ms);
  }, []);
  const stopAsking = useCallback(() => clearInterval(timer.current), []);
  usePolling(reading, startAsking, stopAsking);

  const columns = useMemo(() => getCompetitorColumns({ t, formatDateTime, businesses, canManage, actions }), [t, formatDateTime, businesses, canManage, actions]);

  return (
    <>
      <DuncitTable<CompetitorRow>
        ariaLabel={t('marketing.competitors.list.title')}
        tableId="marketing-competitors"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={actions.open}
        refetchRef={refetchRef}
        emptyText={t('marketing.competitors.list.empty')}
        searchPlaceholder={t('marketing.competitors.list.search')}
        defaultSort={{ field: 'last_score', dir: 'desc' }}
        toolbarActions={
          <DuncitButton variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setAdding(true)} data-testid="add-competitor">
            {t('marketing.competitors.add')}
          </DuncitButton>
        }
      />
      <CompetitorDialog open={adding} competitor={null} businesses={businesses} businessId={business.id} onClose={() => setAdding(false)} onSaved={() => refetchRef.current?.()} />
    </>
  );
}
