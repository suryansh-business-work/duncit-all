import { useEffect, useRef, type ReactNode } from 'react';
import { Linking } from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
  type BarcodeSettings,
} from 'expo-camera';
import { Text, YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@/components/DuncitButton';
import { fireAndForget } from '@/utils/fire-and-forget';

const QR_ONLY: BarcodeSettings = { barcodeTypes: ['qr'] };

/** The scanner's words, already translated: each place that scans says what it scans. */
export interface QrScannerCopy {
  /** Read by a screen reader for the live picture. */
  view: string;
  hint: string;
  /** Why it asks for the camera, and the button that allows it. */
  ask: string;
  allow: string;
  /** Refused for good: where to turn it on, and the button that goes there. */
  blocked: string;
  settings: string;
  /** Closes the scanner to type instead. */
  close: string;
}

/** One line, then the button that acts on it. */
function Ask({
  text,
  testID,
  action,
}: Readonly<{ text: string; testID: string; action: ReactNode }>) {
  return (
    <YStack gap={12}>
      <Text testID={testID} role="status" fontSize={14} color="$color">
        {text}
      </Text>
      {action}
    </YStack>
  );
}

/**
 * Scans one code (expo-camera; QR codes only unless `codes` names others) and
 * hands the first one read to `onScanned`; the frames never leave the phone. It asks
 * for the camera by itself, once, and points to the phone's settings when it is
 * refused for good. Typing instead is always one tap away.
 */
export function QrScanner({
  copy,
  testID,
  codes = QR_ONLY,
  onScanned,
  onClose,
}: Readonly<{
  copy: QrScannerCopy;
  testID: string;
  /** Which kinds of code to read; keep it a constant, so the camera is not set up again on every render. */
  codes?: BarcodeSettings;
  onScanned: (payload: string) => void;
  onClose: () => void;
}>) {
  const [permission, requestPermission] = useCameraPermissions();
  const asked = useRef(false);
  const mayAsk = permission !== null && !permission.granted && permission.canAskAgain;
  useEffect(() => {
    if (!mayAsk || asked.current) return;
    asked.current = true;
    fireAndForget(requestPermission());
  }, [mayAsk, requestPermission]);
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
        <YStack width="100%" aspectRatio={1} borderRadius={radii.xs} overflow="hidden">
          <CameraView
            testID={`${testID}-camera`}
            accessibilityLabel={copy.view}
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={codes}
            onBarcodeScanned={scanned}
          />
        </YStack>
        <Text fontSize={13} color="$muted" textAlign="center">
          {copy.hint}
        </Text>
      </YStack>
    );
  } else if (permission?.canAskAgain) {
    body = (
      <Ask
        text={copy.ask}
        testID={`${testID}-note`}
        action={
          <DuncitButton
            testID={`${testID}-allow`}
            label={copy.allow}
            fullWidth
            onPress={() => fireAndForget(requestPermission())}
          />
        }
      />
    );
  } else if (permission) {
    body = (
      <Ask
        text={copy.blocked}
        testID={`${testID}-note`}
        action={
          <DuncitButton
            testID={`${testID}-settings`}
            label={copy.settings}
            variant="outline"
            fullWidth
            onPress={() => fireAndForget(Linking.openSettings())}
          />
        }
      />
    );
  }

  return (
    <YStack testID={`${testID}-scanner`} gap={12}>
      {body}
      <DuncitButton
        testID={`${testID}-type`}
        label={copy.close}
        variant="outline"
        fullWidth
        onPress={onClose}
      />
    </YStack>
  );
}
