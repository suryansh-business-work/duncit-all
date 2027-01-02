import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { PinnedActions } from '@/components/PinnedActions';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { AddDeviceDialog } from './AddDeviceDialog';
import { DeviceDialog } from './DeviceDialog';
import { DeviceRow } from './DeviceRow';
import type { VenueSmartDevice } from './deviceRoles';
import { LoadStates } from './LoadStates';
import { useDevices } from './useDevices';
import { VenueSmartPage } from './VenueSmartPage';

/** One of the list's two groups, under its plain heading; nothing when it is empty. */
function DeviceGroup({
  titleKey,
  devices,
  onOpen,
  testID,
}: Readonly<{
  titleKey: string;
  devices: readonly VenueSmartDevice[];
  onOpen: (device: VenueSmartDevice) => void;
  testID: string;
}>) {
  const { t } = useTranslation();
  if (devices.length === 0) return null;
  return (
    <SurfaceCard testID={testID} gap={4}>
      <Text role="heading" fontSize={15} fontWeight="700" color="$color">
        {t(titleKey)}
      </Text>
      {devices.map((device) => (
        <DeviceRow key={device.id} device={device} onOpen={onOpen} />
      ))}
    </SurfaceCard>
  );
}

/** The picked venue's devices: add one with a code, or open one to rename, change or remove it. */
function DevicesBody({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const devices = useDevices(venueId);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<VenueSmartDevice | null>(null);
  const list = devices.data;
  const empty = list !== null && list.management.length + list.local_ai.length === 0;

  return (
    <YStack gap={16}>
      <PinnedActions>
        <DuncitButton
          testID="venue-smart-devices-add"
          label={t('venueSmartCameras.devices.add')}
          icon={<MaterialIcons name="add" size={20} color={onPrimary} />}
          size="lg"
          fullWidth
          onPress={() => setAdding(true)}
        />
      </PinnedActions>
      <LoadStates state={devices} testID="venue-smart-devices">
        {empty ? (
          <EmptyState
            testID="venue-smart-devices-empty"
            icon="devices"
            title={t('venueSmartCameras.devices.emptyTitle')}
            hint={t('venueSmartCameras.devices.emptyHint')}
          />
        ) : null}
        <DeviceGroup
          testID="venue-smart-devices-management"
          titleKey="venueSmartCameras.devices.groupManagement"
          devices={list?.management ?? []}
          onOpen={setOpen}
        />
        <DeviceGroup
          testID="venue-smart-devices-local-ai"
          titleKey="venueSmartCameras.devices.groupLocalAi"
          devices={list?.local_ai ?? []}
          onOpen={setOpen}
        />
      </LoadStates>
      <AddDeviceDialog
        open={adding}
        venueId={venueId}
        onClose={() => {
          setAdding(false);
          devices.retry();
        }}
      />
      <DeviceDialog device={open} onClose={() => setOpen(null)} onChanged={devices.retry} />
    </YStack>
  );
}

/**
 * Venue Smart: the venue's paired phones and tablets — the counter, the
 * kitchen, camera phones and AI processors — with who is online.
 */
export function DevicesScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartPage
      title={t('venueSmart.more.devices')}
      testID="venue-smart-devices-screen"
      on={isOn(VENUE_SMART_FLAGS.DEVICES)}
    >
      {(venueId) => <DevicesBody venueId={venueId} />}
    </VenueSmartPage>
  );
}
