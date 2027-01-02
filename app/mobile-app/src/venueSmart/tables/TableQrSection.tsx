import { useState } from 'react';
import { Share } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { TableQrPicture } from './TableQrPicture';
import { useFloorAction } from './useFloorQuery';
import { useTableQrCode } from './useTableQrCode';

interface Props {
  id: string;
  label: string;
  qrToken: string;
  /** A new QR is being made. */
  rotating: boolean;
  onRotate: () => Promise<void>;
}

/**
 * The table's QR: the picture guests scan, the code it carries, Share (the
 * menu link), and "New QR" — which, after a plain warning, retires every
 * sticker already printed for the table. Keyed by the QR token, so a new QR
 * loads its own picture.
 */
export function TableQrSection({ id, label, qrToken, rotating, onRotate }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, color } = useThemeColors();
  const [confirming, setConfirming] = useState(false);
  const share = useFloorAction('shareQr');
  const picture = useTableQrCode(id);
  const link = picture.qr?.url;

  const shareLink = (url: string) =>
    fireAndForget(
      share.run(
        'share',
        () =>
          Share.share({
            message: t('venueSmartFloor.qr.shareMessage', { vars: { name: label, url } }),
          }),
        'venueSmartFloor.qr.shareFailed',
      ),
    );
  const rotate = async () => {
    await onRotate();
    setConfirming(false);
  };

  return (
    <SurfaceCard testID="table-qr" gap={12}>
      <XStack alignItems="center" gap={8}>
        <MaterialIcons name="qr-code-2" size={28} color={accent} />
        <Text role="heading" flex={1} fontSize={16} fontWeight="700" color="$color">
          {t('venueSmartFloor.qr.heading')}
        </Text>
      </XStack>
      <Text fontSize={14} color="$muted">
        {t('venueSmartFloor.qr.hint')}
      </Text>
      <TableQrPicture
        label={label}
        qr={picture.qr}
        isLoading={picture.isLoading}
        error={picture.error}
        onRetry={picture.reload}
      />
      <YStack backgroundColor="$soft" borderRadius={12} padding={12} gap={2}>
        <Text fontSize={12} color="$muted">
          {t('venueSmartFloor.qr.code')}
        </Text>
        <Text testID="table-qr-code" selectable fontSize={15} fontWeight="600" color="$color">
          {qrToken}
        </Text>
      </YStack>
      {share.error ? (
        <Text role="alert" testID="table-qr-share-error" fontSize={13} color="$danger">
          {share.error}
        </Text>
      ) : null}
      <XStack gap={8}>
        {link ? (
          <YStack flex={1}>
            <DuncitButton
              testID="table-qr-share"
              label={t('venueSmartFloor.qr.share')}
              variant="soft"
              icon={<MaterialIcons name="ios-share" size={18} color={accent} />}
              fullWidth
              onPress={() => shareLink(link)}
            />
          </YStack>
        ) : null}
        <YStack flex={1}>
          <DuncitButton
            testID="table-qr-rotate"
            label={t('venueSmartFloor.qr.rotate')}
            variant="outline"
            tone="neutral"
            icon={<MaterialIcons name="refresh" size={18} color={color} />}
            fullWidth
            onPress={() => setConfirming(true)}
          />
        </YStack>
      </XStack>
      <ConfirmDialog
        open={confirming}
        testID="table-qr-rotate-confirm"
        title={t('venueSmartFloor.qr.rotateTitle')}
        message={t('venueSmartFloor.qr.rotateBody')}
        confirmLabel={t('venueSmartFloor.qr.rotateConfirm')}
        cancelLabel={t('venueSmartFloor.form.cancel')}
        destructive
        busy={rotating}
        onConfirm={() => fireAndForget(rotate())}
        onCancel={() => setConfirming(false)}
      />
    </SurfaceCard>
  );
}
