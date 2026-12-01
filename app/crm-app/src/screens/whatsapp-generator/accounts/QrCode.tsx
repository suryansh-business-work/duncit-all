import { Image } from 'react-native';
import { Spinner, Text, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

const QR_SIZE = 240;

interface Props {
  qr: string | undefined;
  /** Beside the spinner until a QR arrives (an account linked before usually needs none). */
  waitingText: string;
}

/** The QR to scan, or a spinner until the gateway hands one over. */
export function QrCode({ qr, waitingText }: Readonly<Props>) {
  const { t } = useTranslation();
  if (qr) {
    return (
      <Image
        source={{ uri: qr }}
        accessible
        accessibilityLabel={t('crm.tools.whatsappQr')}
        style={{ width: QR_SIZE, height: QR_SIZE }}
        testID="wa-qr"
      />
    );
  }
  return (
    <YStack
      role="status"
      aria-live="polite"
      width={QR_SIZE}
      height={QR_SIZE}
      padding="$4"
      gap="$3"
      alignItems="center"
      justifyContent="center"
      borderWidth={1}
      borderColor="$borderColor"
      borderRadius={RADII.md}
      testID="wa-qr-waiting"
    >
      <Spinner color="$accentText" />
      <Text color="$muted" textAlign="center">
        {waitingText}
      </Text>
    </YStack>
  );
}
