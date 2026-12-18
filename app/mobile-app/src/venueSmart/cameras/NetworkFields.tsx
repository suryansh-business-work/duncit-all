import type { Control, UseFormSetValue } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { VenueCameraKind } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { CameraQrFill } from '@/venueSmart/cameras/CameraQrFill';
import { CameraSignInFields } from '@/venueSmart/cameras/cameraSignIn';
import { useLanCameraDiscovery } from '@/venueSmart/cameras/useLanCameraDiscovery';

import type { AddCameraValues } from './cameraCopy';
import { LanCameraSearch, LanStreamCheck } from './LanCameraTools';
import { StreamChoice } from './StreamChoice';

/** A tool that runs on the phone that runs the camera: shown, but plainly not from here. */
function OnDeviceEntry({ labelKey, testID }: Readonly<{ labelKey: string; testID: string }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  return (
    <XStack
      testID={testID}
      aria-disabled
      alignItems="center"
      gap={12}
      minHeight={48}
      padding={12}
      borderRadius={16}
      backgroundColor="$soft"
    >
      <MaterialIcons name="phonelink-setup" size={22} color={muted} />
      <YStack flex={1}>
        <Text fontSize={15} fontWeight="600" color="$muted">
          {t(labelKey)}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('venueSmartCameras.cameras.form.onDevice')}
        </Text>
      </YStack>
    </XStack>
  );
}

/**
 * Where a network camera is on the venue's network: scanned from its QR, or
 * typed — its address, port, stream (by maker, or its path) and, for a
 * recorder, the channel (several at once while adding), then its sign-in
 * (CameraSignInFields: typed and kept only where the phone can keep it). Where this phone can
 * search the network and check the stream (Venue Studio) it does both here;
 * elsewhere they are shown as the jobs of the phone that runs the camera.
 */
export function NetworkFields({
  control,
  setValue,
  kind,
  adding = false,
}: Readonly<{
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  kind: VenueCameraKind;
  adding?: boolean;
}>) {
  const { t } = useTranslation();
  const discovery = useLanCameraDiscovery();
  return (
    <YStack gap={14}>
      <CameraQrFill setValue={setValue} kind={kind} />
      {discovery.supported ? (
        <LanCameraSearch discovery={discovery} control={control} setValue={setValue} kind={kind} />
      ) : (
        <OnDeviceEntry
          labelKey={'venueSmartCameras.cameras.form.search'}
          testID="venue-smart-camera-search"
        />
      )}
      <FormTextField
        control={control}
        name="host"
        label={t('venueSmartCameras.cameras.form.host')}
        hint={t('venueSmartCameras.cameras.form.hostHint')}
        autoCapitalize="none"
        keyboardType="url"
        required
      />
      <XStack gap={12}>
        <YStack flex={1}>
          <FormTextField
            control={control}
            name="port"
            label={t('venueSmartCameras.cameras.form.port')}
            hint={t('venueSmartCameras.cameras.form.portHint')}
            keyboardType="number-pad"
            digitsOnly
            maxLength={5}
          />
        </YStack>
        {kind === VenueCameraKind.NvrChannel ? (
          <YStack flex={1}>
            {adding ? (
              <FormTextField
                control={control}
                name="channel"
                label={t('venueSmartCameras.cameras.form.channels')}
                hint={t('venueSmartCameras.cameras.form.channelsHint')}
                required
              />
            ) : (
              <FormTextField
                control={control}
                name="channel"
                label={t('venueSmartCameras.cameras.form.channel')}
                keyboardType="number-pad"
                digitsOnly
                maxLength={3}
                required
              />
            )}
          </YStack>
        ) : null}
      </XStack>
      <StreamChoice control={control} setValue={setValue} kind={kind} />
      <FormTextField
        control={control}
        name="path"
        label={t('venueSmartCameras.cameras.form.path')}
        hint={t('venueSmartCameras.cameras.form.pathHint')}
        autoCapitalize="none"
      />
      <CameraSignInFields control={control} />
      {discovery.supported ? (
        <LanStreamCheck discovery={discovery} control={control} />
      ) : (
        <OnDeviceEntry
          labelKey={'venueSmartCameras.cameras.form.checkStream'}
          testID="venue-smart-camera-check"
        />
      )}
    </YStack>
  );
}
