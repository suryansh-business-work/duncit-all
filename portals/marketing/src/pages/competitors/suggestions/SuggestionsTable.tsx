import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { canManageCompetitors } from '../paths';
import { COMPETITOR_SUGGESTIONS_TABLE, DELETE_COMPETITOR_SUGGESTION, UPDATE_COMPETITOR_SUGGESTIONS } from '../queries';
import SuggestionDialog from '../suggestion-form';
import { useAction } from '../useAction';
import type { Suggestion, SuggestionStatus } from '../types';
import BulkBar from './BulkBar';
import { getSuggestionColumns } from './suggestionColumns';
import SuggestionDrawer from './SuggestionDrawer';

const getRowId = (row: Suggestion) => row.id;

interface Props {
  /** One business's, or (on a competitor's page) those that rest on it. */
  businessId?: string;
  competitorId?: string;
}

/** The action items as a table: tick some to move them on together, or open one to work it. */
export default function SuggestionsTable({ businessId, competitorId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { user } = useUserData();
  const canManage = canManageCompetitors(user?.roles);
  const confirm = useConfirm();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState<Suggestion | null>(null);
  const [adding, setAdding] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const { busy, run } = useAction();
  const [update] = useMutation(UPDATE_COMPETITOR_SUGGESTIONS);
  const [remove] = useMutation(DELETE_COMPETITOR_SUGGESTION);

  const act = useCallback(
    async (what: string, work: () => Promise<unknown>, done: string) => {
      const ok = await run(what, work, done);
      if (ok) {
        refetchRef.current?.();
        clearRef.current?.();
        setTicked([]);
      }
      return ok;
    },
    [run],
  );

  const setStatus = useCallback(
    (ids: string[], status: SuggestionStatus) => fireAndForget(act('status', () => update({ variables: { ids, input: { status } } }), t('marketing.competitors.saved')), logs.portal.marketing, 'competitors', 'status'),
    [act, t, update],
  );
  const save = async (id: string, input: Record<string, unknown>) => {
    const ok = await act('work', () => update({ variables: { ids: [id], input } }), t('marketing.competitors.saved'));
    if (ok) setOpen(null);
    return ok;
  };
  const actions = useMemo(
    () => ({
      open: setOpen,
      setStatus: (row: Suggestion, status: SuggestionStatus) => setStatus([row.id], status),
      remove: (row: Suggestion) => {
        const ask = async () => {
          const yes = await confirm({ title: t('marketing.competitors.suggestions.deleteTitle'), message: row.title, confirmLabel: t('marketing.competitors.delete'), destructive: true });
          if (yes) await act('delete', () => remove({ variables: { id: row.id } }), t('marketing.competitors.deleted'));
        };
        fireAndForget(ask(), logs.portal.marketing, 'competitors', 'delete');
      },
    }),
    [act, confirm, remove, setStatus, t],
  );

  const variables = useMemo(() => ({ business_id: businessId ?? null, competitor_id: competitorId ?? null }), [businessId, competitorId]);
  const fetchRows = useApolloTableFetch<Suggestion>(client, COMPETITOR_SUGGESTIONS_TABLE, 'competitorSuggestionsTable', { extraVariables: variables }, [variables]);
  const columns = useMemo(() => getSuggestionColumns({ t, formatDate, canManage, actions }), [t, formatDate, canManage, actions]);
  const selection = useMemo(() => ({ clearRef, onChange: (rows: Suggestion[]) => setTicked(rows.map(({ id }) => id)) }), []);

  return (
    <Stack spacing={1.5}>
      {ticked.length > 0 && <BulkBar count={ticked.length} busy={busy} onStatus={(status) => setStatus(ticked, status)} />}
      <DuncitTable<Suggestion>
        ariaLabel={t('marketing.competitors.suggestions.listTitle')}
        tableId="marketing-competitor-suggestions"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setOpen}
        refetchRef={refetchRef}
        selection={selection}
        emptyText={t('marketing.competitors.suggestions.empty')}
        searchPlaceholder={t('marketing.competitors.suggestions.search')}
        defaultSort={{ field: 'impact', dir: 'desc' }}
        toolbarActions={
          businessId && (
            <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} data-testid="add-suggestion">
              {t('marketing.competitors.suggestions.add')}
            </DuncitButton>
          )
        }
      />
      <SuggestionDrawer suggestion={open} busy={busy} onClose={() => setOpen(null)} onSave={save} />
      {businessId && <SuggestionDialog open={adding} businessId={businessId} onClose={() => setAdding(false)} onSaved={() => refetchRef.current?.()} />}
    </Stack>
  );
}
