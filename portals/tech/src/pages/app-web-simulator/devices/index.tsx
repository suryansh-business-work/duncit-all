import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../shared/access';
import { useSimulatorAction } from '../shared/useSimulatorAction';
import DeviceDialog from './DeviceDialog';
import { buildDeviceColumns } from './columns';
import { DEVICES_TABLE, DUPLICATE_DEVICE, SET_DEVICE_ARCHIVED, type DeviceRow } from './queries';

const getRowId = (row: DeviceRow) => row.id;

/** Device Profiles: what a session looks like. Everybody sees them; an administrator changes them. */
export default function DevicesPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const { can } = useSimulatorAccess();
  const manages = can('simulator.settings.manage');
  const { run } = useSimulatorAction('SimulatorDevices');
  const [duplicate] = useMutation(DUPLICATE_DEVICE);
  const [setArchived] = useMutation(SET_DEVICE_ARCHIVED);
  const refetchRef = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState<{ device: DeviceRow | null } | null>(null);
  const fetchRows = useApolloTableFetch<DeviceRow>(client, DEVICES_TABLE, 'simulatorDevicesTable');
  const reload = useCallback(() => refetchRef.current?.(), []);

  const onEdit = useCallback((device: DeviceRow) => setOpen({ device }), []);

  const onDuplicate = useCallback(
    async (device: DeviceRow) => {
      const done = await run('duplicateDevice', () => duplicate({ variables: { id: device.id } }), t('simulatorAdmin.devices.duplicated'));
      if (done) reload();
    },
    [duplicate, reload, run, t],
  );

  const onArchive = useCallback(
    async (device: DeviceRow) => {
      const archived = !device.archived;
      const ok =
        !archived ||
        (await confirm({
          title: t('simulatorAdmin.devices.archiveTitle'),
          message: t('simulatorAdmin.devices.archiveBody', { vars: { name: device.name } }),
          confirmLabel: t('simulatorAdmin.devices.archive'),
          destructive: true,
        }));
      if (!ok) return;
      const done = await run('archiveDevice', () => setArchived({ variables: { id: device.id, archived } }), t('shell.common.saved'));
      if (done) reload();
    },
    [confirm, reload, run, setArchived, t],
  );

  const columns = useMemo(
    () => buildDeviceColumns(t, manages ? { onEdit, onDuplicate, onArchive } : null),
    [manages, onArchive, onDuplicate, onEdit, t],
  );

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.devices')} subtitle={t('simulatorAdmin.devices.subtitle')} />
      <Alert severity="info">{t('simulatorAdmin.devices.emulationNote')}</Alert>
      <DuncitTable<DeviceRow>
        ariaLabel={t('simulator.nav.devices')}
        tableId="tech-simulator-devices"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        emptyText={t('simulatorAdmin.devices.empty')}
        searchPlaceholder={t('simulatorAdmin.devices.search')}
        toolbarActions={
          manages && (
            <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setOpen({ device: null })}>
              {t('simulatorAdmin.devices.add')}
            </DuncitButton>
          )
        }
      />
      {open && <DeviceDialog device={open.device} onClose={() => setOpen(null)} onSaved={reload} />}
    </Stack>
  );
}
