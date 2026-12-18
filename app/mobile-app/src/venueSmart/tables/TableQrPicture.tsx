import { Spinner, Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import type { TableQrPicture as Picture } from './useTableQrCode';

const QR_SIZE = 200;

interface Props {
  label: string;
  qr: Picture | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => Promise<void>;
}

/** The QR picture guests scan, or why it is not there with a Retry. */
export function TableQrPicture({ label, qr, isLoading, error, onRetry }: Readonly<Props>) {
  const { t } = useTranslation();
  if (error) {
    return (
      <YStack alignItems="center" gap={8}>
        <Text
          role="alert"
          testID="table-qr-picture-error"
          fontSize={13}
          color="$danger"
          textAlign="center"
        >
          {error}
        </Text>
        <DuncitButton
          testID="table-qr-picture-retry"
          label={t('venueSmartFloor.retry')}
          variant="outline"
          tone="neutral"
          size="sm"
          onPress={() => fireAndForget(onRetry())}
        />
      </YStack>
    );
  }
  return (
    <YStack alignItems="center" justifyContent="center" minHeight={QR_SIZE + 16}>
      {qr && !isLoading ? (
        <YStack padding={8} borderRadius={16} backgroundColor="$background">
          <AppImage
            testID="table-qr-picture"
            source={{ uri: qr.qr_data_url }}
            resizeMode="contain"
            style={{ width: QR_SIZE, height: QR_SIZE }}
            accessibilityLabel={t('venueSmartFloor.qr.qrAlt', { vars: { name: label } })}
          />
        </YStack>
      ) : (
        <Spinner testID="table-qr-picture-loading" size="large" color="$primary" />
      )}
    </YStack>
  );
}
