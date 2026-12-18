import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { VenuePosOrderStatus, type VsPosBillFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import { useBackToPosHome } from '@/venueSmart/pos/useBackToPosHome';

import { money } from './money';
import { VsPosResumeDocument, VsPosSendKitchenDocument } from './mutations';
import { ErrorLine } from './PosBits';
import { usePosNav } from './posNav';
import { usePosRequest } from './usePosRequest';
import type { PosWrite } from './usePosWrite';

interface Props {
  bill: VsPosBillFragment;
  symbol?: string;
  write: PosWrite;
  onBill: (next: VsPosBillFragment) => void;
  onSent: () => void;
  onMore: () => void;
}

/** The bill's next step: take payment (with Send to kitchen and More beside it), resume a held bill, or the receipt. */
export function BillFooter({ bill, symbol, write, onBill, onSent, onMore }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = usePosNav();
  const backToPos = useBackToPosHome();
  const request = usePosRequest();
  const busy = write.busy !== null;
  const step = { order_id: bill.id };

  if (bill.status === VenuePosOrderStatus.Paid) {
    return (
      <DuncitButton
        testID="pos-bill-receipt"
        label={t('venueSmartPos.bill.viewReceipt')}
        size="lg"
        fullWidth
        onPress={() => navigation.navigate('VenueSmartPosReceipt', { orderId: bill.id })}
      />
    );
  }
  if (bill.status === VenuePosOrderStatus.Void) {
    return (
      <DuncitButton
        testID="pos-bill-back"
        label={t('venueSmartPos.bill.backToPos')}
        variant="outline"
        tone="neutral"
        fullWidth
        onPress={backToPos}
      />
    );
  }
  if (bill.status === VenuePosOrderStatus.Held) {
    const resume = () =>
      write.run(
        `resume:${bill.id}:${bill.version}`,
        (opId) => request(VsPosResumeDocument, { input: { ...step, client_op_id: opId } }),
        (data) => onBill(data.resumeVenuePosOrder),
      );
    return (
      <YStack gap={8}>
        <ErrorLine testID="pos-bill-error" message={write.error} />
        <DuncitButton
          testID="pos-bill-resume"
          label={t('venueSmartPos.bill.resume')}
          size="lg"
          fullWidth
          loading={busy}
          onPress={() => fireAndForget(resume())}
        />
      </YStack>
    );
  }

  const unsent = bill.lines.some((line) => !line.sent && !line.voided);
  const sendKitchen = () =>
    write.run(
      `kitchen:${bill.id}:${bill.version}`,
      (opId) => request(VsPosSendKitchenDocument, { input: { ...step, client_op_id: opId } }),
      (data) => {
        onBill(data.sendVenuePosKot.order);
        onSent();
      },
    );
  return (
    <YStack gap={8}>
      <ErrorLine testID="pos-bill-error" message={write.error} />
      <XStack gap={8}>
        {unsent ? (
          <YStack flex={1}>
            <DuncitButton
              testID="pos-bill-kitchen"
              label={t('venueSmartPos.bill.sendKitchen')}
              variant="outline"
              fullWidth
              disabled={busy}
              onPress={() => fireAndForget(sendKitchen())}
            />
          </YStack>
        ) : null}
        <YStack flex={1}>
          <DuncitButton
            testID="pos-bill-more"
            label={t('venueSmartPos.bill.more')}
            variant="outline"
            tone="neutral"
            fullWidth
            disabled={busy}
            onPress={onMore}
          />
        </YStack>
      </XStack>
      <DuncitButton
        testID="pos-bill-pay"
        label={t('venueSmartPos.bill.takePayment', {
          vars: { amount: money(bill.due_paise, symbol) },
        })}
        size="lg"
        fullWidth
        disabled={busy || bill.lines.every((line) => line.voided)}
        onPress={() => navigation.navigate('VenueSmartPosPay', { orderId: bill.id })}
      />
    </YStack>
  );
}
