import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import ApplicationDialog from './ApplicationDialog';
import { buildApplicationColumns } from './columns';
import { APPLICATIONS_TABLE, CHECK_APPLICATION, SET_APPLICATION_ENABLED, type ApplicationRow } from './queries';

const getRowId = (row: ApplicationRow) => row.id;

/** The applications the simulator can open, in each environment. */
export default function ApplicationsPanel() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const { run } = useSimulatorAction('SimulatorApplications');
  const [setEnabled] = useMutation(SET_APPLICATION_ENABLED);
  const [check] = useMutation(CHECK_APPLICATION);
  const refetchRef = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState<{ application: ApplicationRow | null } | null>(null);
  const fetchRows = useApolloTableFetch<ApplicationRow>(client, APPLICATIONS_TABLE, 'simulatorApplicationsTable');
  const reload = useCallback(() => refetchRef.current?.(), []);

  const onEdit = useCallback((application: ApplicationRow) => setOpen({ application }), []);

  const onToggle = useCallback(
    async ({ id, name, enabled }: ApplicationRow) => {
      const ok =
        !enabled ||
        (await confirm({
          title: t('simulatorAdmin.applications.disableTitle'),
          message: t('simulatorAdmin.applications.disableBody', { vars: { name } }),
          confirmLabel: t('simulatorAdmin.applications.disable'),
          destructive: true,
        }));
      if (!ok) return;
      const done = await run('switchApplication', () => setEnabled({ variables: { id, enabled: !enabled } }), t('shell.common.saved'));
      if (done) reload();
    },
    [confirm, reload, run, setEnabled, t],
  );

  const onCheck = useCallback(
    async ({ id, name }: ApplicationRow) => {
      const health = await run('checkApplication', async () => (await check({ variables: { id } })).data?.checkSimulatorApplication);
      if (!health) return;
      reload();
      const vars = { name, code: health.health_code, ms: health.health_ms };
      if (health.health_status === 'UP') notifySuccess(t('simulatorAdmin.applications.checkUp', { vars }));
      else notifyError(t('simulatorAdmin.applications.checkDown', { vars }));
    },
    [check, reload, run, t],
  );

  const columns = useMemo(() => buildApplicationColumns(t, { onEdit, onCheck, onToggle }), [onCheck, onEdit, onToggle, t]);

  return (
    <>
      <DuncitTable<ApplicationRow>
        ariaLabel={t('simulatorAdmin.settings.tabApplications')}
        tableId="tech-simulator-applications"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        emptyText={t('simulatorAdmin.applications.empty')}
        searchPlaceholder={t('simulatorAdmin.applications.search')}
        toolbarActions={
          <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setOpen({ application: null })}>
            {t('simulatorAdmin.applications.add')}
          </DuncitButton>
        }
      />
      {open && <ApplicationDialog application={open.application} onClose={() => setOpen(null)} onSaved={reload} />}
    </>
  );
}
