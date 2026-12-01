import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { BackHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { AUDIENCE_PATHS } from '../audiences-page/paths';
import { getAudienceListColumns } from './audience-list-columns';
import { DuplicateListDialog } from './duplicate-list-form';
import { AUDIENCE_LISTS_TABLE, DELETE_AUDIENCE_LIST } from './queries';
import type { AudienceListRow } from './helpers';

const getRowId = (row: AudienceListRow) => row.id;

interface Props {
  /** Lists of Duncit accounts, or of CRM leads. */
  kind: AudienceListRow['kind'];
}

/** The saved lists of one kind, and a way to make one. */
export default function AudienceListsPage({ kind }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const { formatDateTime } = useDateFormat();
  const refetchRef = useRef<(() => void) | null>(null);
  const [target, setTarget] = useState<AudienceListRow | null>(null);
  const [copying, setCopying] = useState<AudienceListRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteList, { loading: deleting }] = useMutation<{ deleteAudienceList: boolean }>(DELETE_AUDIENCE_LIST);
  const crm = kind === 'CRM';

  const fetchRows = useApolloTableFetch<AudienceListRow>(
    client,
    AUDIENCE_LISTS_TABLE,
    'audienceListsTable',
    { extraVariables: { kind } },
    [kind],
  );
  const openList = useCallback((row: AudienceListRow) => navigate(AUDIENCE_PATHS.list(row.id)), [navigate]);
  const columns = useMemo(
    () => getAudienceListColumns({ kind, formatDate: formatDateTime, onDelete: setTarget, onDuplicate: setCopying }, t),
    [t, kind, formatDateTime],
  );

  const closeConfirm = () => {
    setTarget(null);
    setError(null);
  };
  const confirmDelete = async (list: AudienceListRow) => {
    setError(null);
    try {
      await deleteList({ variables: { id: list.id } });
    } catch (e) {
      setError(parseApiError(e, t('marketing.audiences.deleteFailed')));
      return;
    }
    notifySuccess(t('marketing.audiences.deleted', { vars: { name: list.name } }));
    setTarget(null);
    refetchRef.current?.();
  };
  const onCopied = (copy: { name: string }) => {
    notifySuccess(t('marketing.audiences.saved', { vars: { name: copy.name } }));
    setCopying(null);
    refetchRef.current?.();
  };

  return (
    <Box>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', mb: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <BackHeader
            onBack={() => navigate(AUDIENCE_PATHS.hub)}
            backAriaLabel={t('marketing.audiences.backToAudiences')}
            eyebrow={crm ? t('marketing.audiences.crmSubtitle') : t('marketing.audiences.inAppSubtitle')}
            title={crm ? t('marketing.audiences.crmTitle') : t('marketing.audiences.inAppTitle')}
          />
        </Box>
        <DuncitButton
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => navigate(crm ? AUDIENCE_PATHS.crmNew : AUDIENCE_PATHS.inAppNew)}
        >
          {t('marketing.audiences.createList')}
        </DuncitButton>
      </Stack>

      <DuncitTable<AudienceListRow>
        ariaLabel={crm ? t('marketing.audiences.crmTitle') : t('marketing.audiences.inAppTitle')}
        tableId={crm ? 'marketing-crm-audience-lists' : 'marketing-audience-lists'}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={openList}
        refetchRef={refetchRef}
        emptyText={crm ? t('marketing.audiences.crmEmpty') : t('marketing.targetAudience.noAudienceListsYetCreateOne')}
        searchPlaceholder={t('marketing.audiences.searchLists')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
      />

      {copying && <DuplicateListDialog list={copying} onClose={() => setCopying(null)} onDone={onCopied} />}

      {/* Rendered only when a list is picked, so the handler needs no null
          guard for a state the dialog can never be confirmed in. */}
      {target && (
        <ConfirmDialog
          open
          title={t('marketing.targetAudience.deleteThisAudienceList')}
          message={error ?? t('marketing.audiences.deleteMessage', { vars: { name: target.name } })}
          confirmLabel={t('shell.common.delete')}
          confirmColor="error"
          loading={deleting}
          busyLabel={t('marketing.audiences.deleting')}
          onClose={closeConfirm}
          onConfirm={() => confirmDelete(target)}
        />
      )}
    </Box>
  );
}
