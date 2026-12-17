import { useQuery } from '@apollo/client/react';
import { FormHelperText, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { VENUE_DEVICE_ROLE_COPY } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { isFeatureOff } from '../common/errors';
import LoadState from '../common/LoadState';
import { useReread, useSmartHost } from '../common/host';
import { WEB_DEVICES } from '../devices/devices.documents';
import ChoiceList from './ChoiceList';

interface Props {
  venueId: string;
  /** Phones and tablets are on for the venue. */
  devicesOn: boolean;
  /** "Which phone films?" for a phone camera, "Which device runs it?" for a network one. */
  labelKey: string;
  value: string;
  onChange: (deviceId: string) => void;
  error?: string;
}

/** Picks the venue's camera phone or AI processor that films or runs the camera; with none paired yet it says so and links to Phones and tablets. */
export default function DevicePicker({ venueId, devicesOn, labelKey, value, onChange, error }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { onNavigate } = useSmartHost();
  const query = useQuery(WEB_DEVICES, { variables: { venue_id: venueId }, skip: !devicesOn, fetchPolicy: 'cache-and-network' });
  if (!devicesOn || isFeatureOff(query.error)) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="camera-devices-off">
        {t('venueSmartCameras.cameras.form.devicesOff')}
      </Typography>
    );
  }
  const devices = query.data?.venueDevices.local_ai;
  const options = (devices ?? []).map((device) => ({ value: device.id, label: device.name, hint: t(VENUE_DEVICE_ROLE_COPY[device.role].labelKey) }));
  return (
    <LoadState loading={!devices} error={devices ? null : query.error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(query.refetch, 'cameraDevices')} testId="camera-devices">
      {options.length === 0 ? (
        <Stack spacing={1} sx={{ alignItems: 'flex-start' }} data-testid="camera-no-devices">
          <Typography variant="body2">{t('venueSmartCameras.cameras.form.noDevices')}</Typography>
          <DuncitButton onClick={() => onNavigate({ to: 'devices' })} variant="outlined">
            {t('venueSmartCameras.devices.add')}
          </DuncitButton>
        </Stack>
      ) : (
        <ChoiceList label={t(labelKey)} options={options} value={value || null} onChange={onChange} testId="camera-device" />
      )}
      {error ? (
        <FormHelperText error role="alert" data-testid="camera-device-error">
          {error}
        </FormHelperText>
      ) : null}
    </LoadState>
  );
}
