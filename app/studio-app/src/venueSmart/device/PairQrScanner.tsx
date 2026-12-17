import { useRef, type ReactNode } from 'react';
import { Linking } from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeSettings,
} from 'expo-camera';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

/** The pairing QR only (`duncitvenue://pair?code=XXXXXX`, or the six digits alone). */
const QR_ONLY: BarcodeSettings = { barcodeTypes: ['qr'] };

/** One line, then the button that acts on it. */
function Ask({ text, action }: Readonly<{ text: string; action: ReactNode }>) {
  return (
    <YStack gap={12}>
      <Text testID="pair-qr-note" role="status" fontSize={14} color="$color">
        {text}
      </Text>
      {action}
    </YStack>
  );
}

/**
 * Scans the QR the owner's phone shows (expo-camera, QR codes only) and hands
 * the first one read to `onScanned`; the frames never leave the phone. Asks
 * for the camera first, and once it is refused for good, points to the
 * phone's settings. Typing the code is always one tap away.
 */
export function PairQrScanner({
  onScanned,
  onClose,
}: Readonly<{ onScanned: (payload: string) => void; onClose: () => void }>) {
  const { t } = useStudioCopy();
  const [permission, requestPermission] = useCameraPermissions();
  // The camera reports the same code on every frame: only the first one counts.
  const read = useRef(false);
  const scanned = ({ data }: BarcodeScanningResult) => {
    if (read.current) return;
    read.current = true;
    onScanned(data);
  };

  let body: ReactNode = null;
  if (permission?.granted) {
    body = (
      <YStack gap={8}>
        <YStack width="100%" aspectRatio={1} borderRadius={16} overflow="hidden">
          <CameraView
            testID="pair-qr-camera"
            accessibilityLabel={t('venueSmart.device.pair.scanView')}
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={QR_ONLY}
            onBarcodeScanned={scanned}
          />
        </YStack>
        <Text fontSize={13} color="$muted" textAlign="center">
          {t('venueSmart.device.pair.scanHint')}
        </Text>
      </YStack>
    );
  } else if (permission?.canAskAgain) {
    body = (
      <Ask
        text={t('venueSmart.device.pair.scanAllow')}
        action={
          <DuncitButton
            testID="pair-qr-allow"
            label={t('venueSmart.device.pair.allowCamera')}
            fullWidth
            onPress={() => fireAndForget(requestPermission())}
          />
        }
      />
    );
  } else if (permission) {
    body = (
      <Ask
        text={t('venueSmart.device.pair.scanBlocked')}
        action={
          <DuncitButton
            testID="pair-qr-settings"
            label={t('venueSmart.device.pair.openSettings')}
            variant="outline"
            fullWidth
            onPress={() => fireAndForget(Linking.openSettings())}
          />
        }
      />
    );
  }

  return (
    <YStack testID="pair-qr-scanner" gap={12}>
      {body}
      <DuncitButton
        testID="pair-qr-type"
        label={t('venueSmart.device.pair.typeInstead')}
        variant="outline"
        fullWidth
        onPress={onClose}
      />
    </YStack>
  );
}
