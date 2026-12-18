import { useState } from 'react';
import { useWatch, type Control, type UseFormSetValue } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { isLanCameraHost } from '@duncit/forms/schemas';
import { guessVenueStreamPath } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { VenueCameraKind } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ChoiceRows } from '../devices/ChoiceRows';
import type { AddCameraValues } from './cameraCopy';
import { cameraPortOf } from './cameraSignIn.types';
import type { LanCamera, LanCameraDiscovery, StreamCheck } from './lanCameraDiscovery.types';

const FILL = { shouldValidate: true, shouldDirty: true } as const;

/**
 * "Find cameras on this Wi-Fi" (ONVIF, on this phone) and what answered:
 * tapping a camera fills its address, port and, for a recorder, its channel,
 * and its light stream when its name gives its maker away.
 * Shown only where the phone can search (Venue Studio's camera runtime).
 */
export function LanCameraSearch({
  discovery,
  control,
  setValue,
  kind,
}: Readonly<{
  discovery: LanCameraDiscovery;
  control: Control<AddCameraValues>;
  setValue: UseFormSetValue<AddCameraValues>;
  kind: VenueCameraKind;
}>) {
  const { t } = useTranslation();
  const host = useWatch({ control, name: 'host' });
  const [searched, setSearched] = useState(false);
  const find = async () => {
    await discovery.search();
    setSearched(true);
  };
  const fillWith = (camera: LanCamera) => {
    setValue('host', camera.host, FILL);
    setValue('port', String(camera.port), FILL);
    const recorder = kind === VenueCameraKind.NvrChannel;
    const path = camera.path || guessVenueStreamPath(camera.name, recorder);
    if (path) setValue('path', path, FILL);
    if (camera.channel !== null && recorder) {
      setValue('channel', String(camera.channel), FILL);
    }
  };
  const pick = (picked: string) => {
    for (const camera of discovery.cameras) if (camera.host === picked) fillWith(camera);
  };
  return (
    <YStack gap={12}>
      <DuncitButton
        testID="venue-smart-camera-find"
        label={t('venueSmartCameras.cameras.form.find')}
        variant="outline"
        fullWidth
        loading={discovery.searching}
        onPress={() => fireAndForget(find())}
      />
      {discovery.cameras.length > 0 ? (
        <ChoiceRows
          testID="venue-smart-camera-found"
          label={t('venueSmartCameras.cameras.form.found')}
          options={discovery.cameras.map((camera) => ({
            value: camera.host,
            label: camera.name,
            hint: camera.host,
            icon: camera.channel === null ? 'videocam' : 'dvr',
          }))}
          value={host}
          onChange={pick}
        />
      ) : null}
      {searched && !discovery.searching && discovery.cameras.length === 0 ? (
        <Text testID="venue-smart-camera-found-none" role="status" fontSize={13} color="$muted">
          {t('venueSmartCameras.cameras.form.foundNone')}
        </Text>
      ) : null}
    </YStack>
  );
}

const RESULT: Readonly<
  Record<StreamCheck, { key: string; icon: 'check-circle' | 'error-outline' | 'info-outline' }>
> = {
  OK: { key: 'venueSmartCameras.cameras.form.checkOk', icon: 'check-circle' },
  UNREACHABLE: { key: 'venueSmartCameras.cameras.form.checkUnreachable', icon: 'error-outline' },
  UNSUPPORTED: { key: 'venueSmartCameras.cameras.form.checkUnsupported', icon: 'info-outline' },
};

/**
 * "Check the stream": asks the camera for its stream from this phone, with the
 * sign-in typed above (used once, in memory) or the one this phone keeps. The
 * answer shows until the address or sign-in changes.
 */
export function LanStreamCheck({
  discovery,
  control,
}: Readonly<{ discovery: LanCameraDiscovery; control: Control<AddCameraValues> }>) {
  const { t } = useTranslation();
  const { success, danger, muted } = useThemeColors();
  const [host, port, path, username, password] = useWatch({
    control,
    name: ['host', 'port', 'path', 'username', 'password'],
  });
  const typed = [host, port, path, username, password].join('\n');
  const [checked, setChecked] = useState<{ typed: string; result: StreamCheck } | null>(null);
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    try {
      const signIn = username.trim() ? { username: username.trim(), password } : null;
      const target = { host: host.trim(), port: cameraPortOf(port), path: path.trim() };
      setChecked({ typed, result: await discovery.checkStream(target, signIn) });
    } finally {
      setChecking(false);
    }
  };
  const result = checked?.typed === typed ? checked.result : null;
  const ink = { OK: success, UNREACHABLE: danger, UNSUPPORTED: muted } as const;
  return (
    <YStack gap={8}>
      <DuncitButton
        testID="venue-smart-camera-check-stream"
        label={t('venueSmartCameras.cameras.form.checkStream')}
        variant="outline"
        fullWidth
        disabled={!isLanCameraHost(host.trim())}
        loading={checking}
        onPress={() => fireAndForget(check())}
      />
      {result ? (
        <XStack testID="venue-smart-camera-stream-result" role="status" gap={8} alignItems="center">
          <MaterialIcons name={RESULT[result].icon} size={18} color={ink[result]} />
          <Text flex={1} fontSize={13} color="$color">
            {t(RESULT[result].key)}
          </Text>
        </XStack>
      ) : null}
    </YStack>
  );
}
