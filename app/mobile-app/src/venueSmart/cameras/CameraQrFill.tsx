import { useState } from 'react';
import type { UseFormSetValue } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { readCameraQr, type CameraQrAddress } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { VenueCameraKind } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { keepsCameraSignIn } from '@/venueSmart/cameras/cameraSignIn';

import { QrScanner } from '../shared/QrScanner';
import type { AddCameraValues } from './cameraCopy';

const FILL = { shouldValidate: true, shouldDirty: true } as const;

/** What to say after a scan: filled in (and where the sign-in went), or not an address at all. */
function noteKey(read: CameraQrAddress | null): string {
  if (!read) return 'venueSmartCameras.cameras.form.qrNotAddress';
  if (!read.signIn) return 'venueSmartCameras.cameras.form.qrFilled';
  return keepsCameraSignIn
    ? 'venueSmartCameras.cameras.form.qrFilledSignIn'
    : 'venueSmartCameras.cameras.form.qrSignInElsewhere';
}

/**
 * "Scan the camera QR": fills the camera's address from its set-up QR. A
 * username and password in it go only into this phone's sign-in fields (Venue
 * Studio), and are dropped where there are none; they are never sent or
 * logged. A maker's own app code is said to be one, and the address is typed.
 */
export function CameraQrFill({
  setValue,
  kind,
}: Readonly<{ setValue: UseFormSetValue<AddCameraValues>; kind: VenueCameraKind }>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const fill = (text: string) => {
    const read = readCameraQr(text);
    setScanning(false);
    setNote(noteKey(read));
    if (!read) return;
    setValue('host', read.host, FILL);
    setValue('port', read.port, FILL);
    setValue('path', read.path, FILL);
    if (read.channel && kind === VenueCameraKind.NvrChannel) {
      setValue('channel', read.channel, FILL);
    }
    if (read.signIn && keepsCameraSignIn) {
      setValue('username', read.signIn.username, FILL);
      setValue('password', read.signIn.password, FILL);
    }
  };

  if (scanning) {
    return (
      <QrScanner
        testID="venue-smart-camera-qr"
        copy={{
          view: t('venueSmartCameras.cameras.form.scanView'),
          hint: t('venueSmartCameras.cameras.form.scanHint'),
          ask: t('venueSmartCameras.cameras.form.scanAllow'),
          allow: t('venueSmartCameras.runtime.permission.allow'),
          blocked: t('venueSmartCameras.runtime.permission.blockedHint'),
          settings: t('venueSmartCameras.runtime.permission.settings'),
          close: t('venueSmartCameras.cameras.form.scanClose'),
        }}
        onScanned={fill}
        onClose={() => setScanning(false)}
      />
    );
  }
  return (
    <YStack gap={8}>
      <DuncitButton
        testID="venue-smart-camera-scan"
        label={t('venueSmartCameras.cameras.form.scanQr')}
        icon={<MaterialIcons name="qr-code-scanner" size={20} color={color} />}
        variant="outline"
        fullWidth
        onPress={() => setScanning(true)}
      />
      {note ? (
        <Text testID="venue-smart-camera-scan-note" role="status" fontSize={13} color="$color">
          {t(note)}
        </Text>
      ) : null}
    </YStack>
  );
}
