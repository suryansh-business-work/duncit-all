import { Text, YStack } from 'tamagui';

import { AppImage } from '@/components/AppImage';
import { VenuePosPaymentStatus, type VsPosBillFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { ActionDialog } from './ActionDialog';
import { money } from './money';
import { PosSpinner } from './PosStates';
import { useUpiPayment, type UpiPayment } from './useUpiPayment';

const QR_SIZE = 240;

interface Props {
  bill: VsPosBillFragment;
  amount: number;
  /** The items this payment is for, when splitting by item. */
  lineIds?: string[];
  /** A QR already waiting on the bill. */
  paymentId?: string;
  onClose: () => void;
  onBill: (next: VsPosBillFragment) => void;
}

/** What the sheet shows for the QR: waiting with the picture, or why it did not work. */
function QrState({
  payment,
  amount,
  checkFailed,
}: Readonly<{ payment: UpiPayment | null; amount: number; checkFailed: boolean }>) {
  const { t } = useTranslation();
  if (payment?.status !== VenuePosPaymentStatus.Pending) {
    return (
      <Text testID="pos-upi-failed" role="alert" fontSize={15} color="$danger" textAlign="center">
        {payment?.failed_reason ?? t('venueSmartPos.upi.failed')}
      </Text>
    );
  }
  return (
    <YStack alignItems="center" gap={8}>
      {payment.qr_image_url ? (
        <AppImage
          testID="pos-upi-qr"
          source={{ uri: payment.qr_image_url }}
          style={{ width: QR_SIZE, height: QR_SIZE }}
          resizeMode="contain"
          accessibilityLabel={t('venueSmartPos.upi.qrLabel', { vars: { amount: money(amount) } })}
        />
      ) : null}
      <Text
        testID="pos-upi-waiting"
        fontSize={16}
        fontWeight="600"
        color="$color"
        aria-live="polite"
      >
        {t('venueSmartPos.upi.waiting')}
      </Text>
      {checkFailed ? (
        <Text testID="pos-upi-check-failed" fontSize={13} color="$muted">
          {t('venueSmartPos.upi.checkFailed')}
        </Text>
      ) : null}
    </YStack>
  );
}

/** UPI: the guest scans the QR; the bill moves on only when the server confirms the money. */
export function UpiDialog({ bill, amount, lineIds, paymentId, onClose, onBill }: Readonly<Props>) {
  const { t } = useTranslation();
  const upi = useUpiPayment({ bill, amount, lineIds, paymentId, onPaid: onBill });
  const { checkNow } = upi;
  let body = null;
  if (upi.starting) body = <PosSpinner testID="pos-upi-starting" />;
  else if (!upi.startError)
    body = <QrState payment={upi.payment} amount={amount} checkFailed={upi.checkFailed} />;
  return (
    <ActionDialog
      open
      onClose={onClose}
      testID="pos-upi"
      close="below"
      title={t('venueSmartPos.upi.title')}
      subtitle={t('venueSmartPos.upi.body')}
      confirmLabel={t(checkNow ? 'venueSmartPos.upi.checkNow' : 'venueSmartPos.upi.retry')}
      onConfirm={checkNow ?? upi.retry}
      busy={upi.starting}
      error={upi.startError}
    >
      <YStack alignItems="center" gap={12}>
        {body}
        <Text testID="pos-upi-amount" fontSize={34} fontWeight="800" color="$color">
          {money(amount)}
        </Text>
      </YStack>
    </ActionDialog>
  );
}
