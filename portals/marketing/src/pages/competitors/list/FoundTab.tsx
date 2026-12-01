import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { ADD_COMPETITOR_CANDIDATE, COMPETITOR_CANDIDATES_TABLE, DISMISS_COMPETITOR_CANDIDATES } from '../queries';
import { useAction } from '../useAction';
import type { Business, Candidate } from '../types';
import { getCandidateColumns } from './candidateColumns';
import SearchPanel from './SearchPanel';

const getRowId = (row: Candidate) => row.id;

/** What a search of the internet found for one business. Nobody is tracked until a person adds them. */
export default function FoundTab({ business }: Readonly<{ business: Business }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const { run } = useAction();
  const [add] = useMutation(ADD_COMPETITOR_CANDIDATE);
  const [dismiss] = useMutation(DISMISS_COMPETITOR_CANDIDATES);
  const refresh = useCallback(() => refetchRef.current?.(), []);

  const actions = useMemo(() => {
    const act = (what: string, work: () => Promise<unknown>, done: string) => {
      const job = async () => {
        if (await run(what, work, done)) refresh();
      };
      fireAndForget(job(), logs.portal.marketing, 'competitors', what);
    };
    return {
      add: (row: Candidate) => act('addCandidate', () => add({ variables: { id: row.id } }), t('marketing.competitors.found.added', { vars: { name: row.name } })),
      dismiss: (row: Candidate) => act('dismissCandidate', () => dismiss({ variables: { ids: [row.id] } }), t('marketing.competitors.found.dismissed', { vars: { name: row.name } })),
    };
  }, [add, dismiss, refresh, run, t]);

  const fetchRows = useApolloTableFetch<Candidate>(client, COMPETITOR_CANDIDATES_TABLE, 'competitorCandidatesTable', { extraVariables: { business_id: business.id } }, [business.id]);
  const columns = useMemo(() => getCandidateColumns({ t, formatDateTime, actions }), [t, formatDateTime, actions]);

  return (
    <Stack spacing={2}>
      <SearchPanel businessId={business.id} onFinished={refresh} />
      <DuncitTable<Candidate>
        ariaLabel={t('marketing.competitors.list.tabFound')}
        tableId="marketing-competitor-candidates"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        emptyText={t('marketing.competitors.found.empty')}
        searchPlaceholder={t('marketing.competitors.found.search')}
        defaultSort={{ field: 'fit_score', dir: 'desc' }}
      />
    </Stack>
  );
}
