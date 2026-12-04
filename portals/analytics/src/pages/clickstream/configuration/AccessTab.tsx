import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Chip, Dialog, DialogTitle, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { DuncitButton } from '@duncit/buttons';
import { actionsColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { reportFailure } from '../common/notify';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { AccessForm, emptyAccess, toAccessInput, type AccessValues } from './access-form';
import { CLICKSTREAM_ACCESS, REMOVE_CLICKSTREAM_ACCESS, SAVE_CLICKSTREAM_ACCESS, type ClickstreamPersonAccess, type ClickstreamRoleAccess } from './access-queries';
import { run } from '../common/run';

const roleSearch = (row: ClickstreamRoleAccess) => row.role;
const personSearch = (row: ClickstreamPersonAccess) => `${row.subject_name} ${row.subject}`;

/** Access Management: what each role and each named person may do in Clickstream. Watching one person is granted person by person. */
export default function AccessTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_ACCESS);
  const [save, saving] = useMutation(SAVE_CLICKSTREAM_ACCESS);
  const [remove, removing] = useMutation(REMOVE_CLICKSTREAM_ACCESS);
  const [editing, setEditing] = useState<{ values: AccessValues; lock: boolean } | null>(null);
  const [removal, setRemoval] = useState<ClickstreamPersonAccess | null>(null);
  const access = data?.getClickstreamAccess;

  const submit = async (values: AccessValues) => {
    try {
      await save({ variables: { input: toAccessInput(values) } });
      notifySuccess(t('analytics.clickstream.state.saved'));
      setEditing(null);
      await refetch();
    } catch (failure) {
      reportFailure(t)(failure);
    }
  };
  const confirmRemove = async () => {
    if (!removal) return;
    try {
      await remove({ variables: { id: removal.id } });
      notifySuccess(t('analytics.clickstream.access.removed'));
      setRemoval(null);
      await refetch();
    } catch (failure) {
      reportFailure(t)(failure);
    }
  };

  const roleColumns = useMemo<Array<DuncitColumn<ClickstreamRoleAccess>>>(
    () => [
      { field: 'role', headerName: t('analytics.clickstream.access.role'), type: 'text', width: 200 },
      { field: 'permissions', headerName: t('analytics.clickstream.access.permissions'), type: 'text', flex: 1, minWidth: 260, sortable: false, filterable: false, cellRenderer: (row) => row.permissions.join(', ') },
      { field: 'customized', headerName: t('analytics.clickstream.access.customized'), type: 'boolean', width: 130, cellRenderer: (row) => (row.customized ? <Chip size="small" label={t('analytics.clickstream.yes')} /> : t('analytics.clickstream.no')) },
      actionsColumn<ClickstreamRoleAccess>({
        onEdit: (row) => setEditing({ values: { ...emptyAccess('ROLE'), subject: row.role, permissions: row.permissions }, lock: true }),
        edit: { disabled: (row) => row.locked, disabledTitle: t('analytics.clickstream.access.locked') },
      }),
    ],
    [t]
  );
  const personColumns = useMemo<Array<DuncitColumn<ClickstreamPersonAccess>>>(
    () => [
      { field: 'subject_name', headerName: t('analytics.clickstream.access.person'), type: 'text', flex: 1, minWidth: 170, cellRenderer: (row) => row.subject_name || row.subject },
      { field: 'permissions', headerName: t('analytics.clickstream.access.permissions'), type: 'text', flex: 1, minWidth: 240, sortable: false, filterable: false, cellRenderer: (row) => row.permissions.join(', ') },
      { field: 'expires_at', headerName: t('analytics.clickstream.access.expiresAt'), type: 'text', width: 170, cellRenderer: (row) => (row.expires_at ? formatDateTime(row.expires_at) : EM_DASH) },
      { field: 'updated_by_name', headerName: t('analytics.clickstream.access.grantedBy'), type: 'text', width: 160 },
      actionsColumn<ClickstreamPersonAccess>({ onDelete: setRemoval }),
    ],
    [t, formatDateTime]
  );

  return (
    <QueryState loading={loading && !access} error={error} onRetry={() => run(refetch(), 'AccessTab')} testId="clickstream-access">
      {access && (
        <Stack spacing={2} data-testid="clickstream-access">
          <SectionCard title={t('analytics.clickstream.access.rolesTitle')}>
            <RowsTable tableId="clickstream-access-roles" rows={access.roles} columns={roleColumns} getRowId={(row) => row.role} searchOf={roleSearch} ariaLabel={t('analytics.clickstream.access.rolesTitle')} />
          </SectionCard>
          <SectionCard
            title={t('analytics.clickstream.access.peopleTitle')}
            subtitle={t('analytics.clickstream.access.peopleSubtitle')}
            action={
              <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ values: emptyAccess('USER'), lock: false })} data-testid="clickstream-access-add">
                {t('analytics.clickstream.access.grant')}
              </DuncitButton>
            }
          >
            <RowsTable tableId="clickstream-access-people" rows={access.people} columns={personColumns} getRowId={(row) => row.id} searchOf={personSearch} ariaLabel={t('analytics.clickstream.access.peopleTitle')} />
          </SectionCard>
          <Dialog open={editing !== null} onClose={() => setEditing(null)} fullWidth maxWidth="sm" aria-labelledby="clickstream-access-title">
            {editing && (
              <>
                <DialogTitle id="clickstream-access-title">{t('analytics.clickstream.access.grant')}</DialogTitle>
                <AccessForm defaultValues={editing.values} lockSubject={editing.lock} permissions={access.permissions} humanOnly={access.human_only} busy={saving.loading} onCancel={() => setEditing(null)} onSubmit={submit} />
              </>
            )}
          </Dialog>
          <ConfirmDialog
            open={removal !== null}
            title={t('analytics.clickstream.access.removeTitle')}
            message={t('analytics.clickstream.access.removeBody', { vars: { name: removal?.subject_name || removal?.subject || '' } })}
            confirmLabel={t('analytics.clickstream.action.delete')}
            cancelLabel={t('analytics.clickstream.action.cancel')}
            destructive
            busy={removing.loading}
            onConfirm={() => run(confirmRemove(), 'AccessTab')}
            onClose={() => setRemoval(null)}
          />
        </Stack>
      )}
    </QueryState>
  );
}
