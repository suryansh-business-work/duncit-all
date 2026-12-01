import { useCallback, useMemo, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Alert, DialogContentText, Stack } from '@mui/material';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { SelectRowsDialog } from '@duncit/forms';
import { fireAndForget, logs } from '@duncit/logs';
import { tableQueryToGql, useRowSelection, type TableQuerySnapshot } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import LeadTable from './LeadTable';
import MemberBulkBar from './MemberBulkBar';
import { CRM_AUDIENCE_MEMBERS_TABLE, REMOVE_CRM_AUDIENCE_MEMBERS } from './queries';
import type { CrmAudienceLead } from './types';

const NO_QUERY: TableQuerySnapshot = { query: { search: '', page: 1, pageSize: 25, sortBy: null, sortDir: 'asc', filters: [] }, total: 0 };
const memberKey = (row: CrmAudienceLead) => `${row.lead_type}:${row.id}`;

const toRef = (key: string) => {
  const [lead_type, id] = key.split(':');
  return { lead_type, id };
};

interface Props {
  listId: string;
  /** When the contact mapping last looked them up, so the table asks again after it has. */
  checkedAt: string;
}

/** The members of a LIVE or GROWING list: ticked, a row range or all of them can be taken out. */
export default function RemovableMembers({ listId, checkedAt }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [snapshot, setSnapshot] = useState<TableQuerySnapshot>(NO_QUERY);
  const [panel, setPanel] = useState<'rows' | 'confirm' | null>(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [remove, { loading }] = useMutation<{ removeCrmAudienceMembers: number }>(REMOVE_CRM_AUDIENCE_MEMBERS);

  // The set the view covers: search and column filters, whatever page or order it is in.
  const setQuery = useMemo(() => {
    const { search, filters } = tableQueryToGql(snapshot.query).query;
    return { search, filters };
  }, [snapshot.query]);
  const picked = useRowSelection<CrmAudienceLead, typeof setQuery>({ setQuery, snapshot, getRowId: useCallback(memberKey, []) });
  const { count, range, all, ids, rowsQuery, onSelect, clearRef } = picked;
  const ticks = useMemo(() => ({ onChange: onSelect, clearRef }), [onSelect, clearRef]);

  const selection = () => {
    if (range) return { query: rowsQuery, row_from: range.from, row_to: range.to };
    return all ? { all_matching: true, query: setQuery } : { members: ids.map(toRef) };
  };

  const close = () => {
    setError(null);
    setPanel(null);
  };

  const confirm = async () => {
    setError(null);
    try {
      const { data } = await remove({ variables: { list_id: listId, selection: selection(), expected: count } });
      notifySuccess(t('marketing.crmAudience.remove.done', { count: data?.removeCrmAudienceMembers ?? 0 }));
      close();
      picked.clear();
      setReload((value) => value + 1);
      // The list's header and counts are other queries of this page.
      await client.refetchQueries({ include: 'active' });
    } catch (error_) {
      logs.portal.marketing.error('CrmAudienceMembers', 'remove', { error: error_ });
      setError(parseApiError(error_, t('marketing.crmAudience.remove.failed')));
    }
  };

  return (
    <Stack spacing={1.5}>
      <MemberBulkBar picked={picked} onSelectRows={() => setPanel('rows')} onRemove={() => setPanel('confirm')} />
      <LeadTable
        query={CRM_AUDIENCE_MEMBERS_TABLE}
        root="crmAudienceMembersTable"
        variables={{ list_id: listId }}
        version={`${listId}:${reload}:${checkedAt}`}
        selection={ticks}
        onQueryChange={setSnapshot}
      />
      <SelectRowsDialog open={panel === 'rows'} total={picked.total} t={t} onClose={close} onSelect={picked.selectRows} />
      <ConfirmDialog
        open={panel === 'confirm'}
        destructive
        title={t('marketing.crmAudience.remove.title', { count })}
        message={
          <Stack spacing={1.5}>
            <DialogContentText>{t('marketing.crmAudience.remove.body')}</DialogContentText>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        }
        confirmLabel={t('marketing.crmAudience.remove.action')}
        busyLabel={t('marketing.crmAudience.remove.busy')}
        loading={loading}
        onClose={close}
        onConfirm={() => fireAndForget(confirm(), logs.portal.marketing, 'CrmAudienceMembers', 'confirm')}
      />
    </Stack>
  );
}
