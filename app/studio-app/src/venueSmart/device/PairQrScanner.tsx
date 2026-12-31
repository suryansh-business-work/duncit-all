import { QrScanner } from '@/venueSmart/shared/QrScanner';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

/**
 * Scans the QR the owner's phone shows to pair this device
 * (`duncitvenue://pair?code=XXXXXX`, or the six digits alone): the shared
 * scanner in the pairing step's words.
 */
export function PairQrScanner({
  onScanned,
  onClose,
}: Readonly<{ onScanned: (payload: string) => void; onClose: () => void }>) {
  const { t } = useStudioCopy();
  return (
    <QrScanner
      testID="pair-qr"
      copy={{
        view: t('venueSmart.device.pair.scanView'),
        hint: t('venueSmart.device.pair.scanHint'),
        ask: t('venueSmart.device.pair.scanAllow'),
        allow: t('venueSmart.device.pair.allowCamera'),
        blocked: t('venueSmart.device.pair.scanBlocked'),
        settings: t('venueSmart.device.pair.openSettings'),
        close: t('venueSmart.device.pair.typeInstead'),
      }}
      onScanned={onScanned}
      onClose={onClose}
    />
  );
}
