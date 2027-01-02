import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import { useReread } from '../common/host';
import { onPhone } from '../common/phone';
import AddDeviceDialog from './AddDeviceDialog';
import DeviceDialog from './DeviceDialog';
import DeviceGroup from './DeviceGroup';
import { WEB_DEVICES, type SmartDevice } from './devices.documents';

/** The picked venue's paired phones and tablets in two groups (counter and kitchen; cameras and AI), with "Add a device". */
export default function DevicesBoard({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<SmartDevice | null>(null);
  const { data, error, refetch } = useQuery(WEB_DEVICES, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const list = data?.venueDevices;
  const reload = reread(refetch, 'reloadDevices');
  return (
    <Stack spacing={2}>
      <PinnedAction testId="devices-add-bar">
        <DuncitButton variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={[{ alignSelf: 'flex-start' }, onPhone({ alignSelf: 'stretch', minHeight: 56 })]} data-testid="devices-add">
          {t('venueSmartCameras.devices.add')}
        </DuncitButton>
      </PinnedAction>
      <LoadState loading={!list} error={list ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'devices')} testId="devices">
        {list && list.management.length + list.local_ai.length > 0 ? (
          <>
            <DeviceGroup titleKey="venueSmartCameras.devices.groupManagement" devices={list.management} onOpen={setOpen} testId="devices-management" />
            <DeviceGroup titleKey="venueSmartCameras.devices.groupLocalAi" devices={list.local_ai} onOpen={setOpen} testId="devices-local-ai" />
          </>
        ) : (
          <Alert severity="info" data-testid="devices-empty">
            <Typography sx={{ fontWeight: 700 }}>{t('venueSmartCameras.devices.emptyTitle')}</Typography>
            {t('venueSmartCameras.devices.emptyHint')}
          </Alert>
        )}
      </LoadState>
      {adding ? (
        <AddDeviceDialog
          venueId={venueId}
          onClose={() => {
            setAdding(false);
            reload();
          }}
        />
      ) : null}
      {open ? <DeviceDialog key={open.id} device={open} onClose={() => setOpen(null)} onChanged={reload} /> : null}
    </Stack>
  );
}
