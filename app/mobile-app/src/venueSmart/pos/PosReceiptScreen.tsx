import { Share } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenuePosOrderStatus, VenuePosPaymentStatus } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useBackToPosHome } from '@/venueSmart/pos/useBackToPosHome';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { BillLines, BillTotals } from './BillSummary';
import { billTitle } from './billText';
import { money } from './money';
import { MoneyRow } from './PosBits';
import { PosFooter, PosPage, PosScroll } from './PosPage';
import { PosStates } from './PosStates';
import { receiptText } from './printText';
import { RefundSection } from './RefundSection';
import { useBill, type PosBillView } from './useBill';

/** What came in, by method; cash shows what was handed over and the change. */
function Payments({ bill, symbol }: Readonly<{ bill: PosBillView; symbol?: string }>) {
  const { t } = useTranslation();
  const paid = bill.payments.filter(
    (payment) => payment.status === VenuePosPaymentStatus.Confirmed,
  );
  return (
    <YStack gap={spacing.sm} testID="pos-receipt-payments">
      {paid.map((payment) => (
        <YStack key={payment.id} gap={spacing.xs}>
          <MoneyRow
            label={t(`venueSmartPos.method.${payment.method}`)}
            value={money(payment.amount_paise, symbol)}
          />
          {payment.change_paise ? (
            <Text fontSize={13} color="$muted">
              {t('venueSmartPos.receipt.change', {
                vars: { change: money(payment.change_paise, symbol) },
              })}
            </Text>
          ) : null}
        </YStack>
      ))}
    </YStack>
  );
}

function ReceiptView({
  venueId,
  bill,
  setBill,
}: Readonly<{ venueId: string; bill: PosBillView; setBill: (next: PosBillView) => void }>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  const isOn = useVenueSmartFlags();
  const backToPos = useBackToPosHome();
  const symbol = bill.receipt?.currency_symbol;
  const paid = bill.status === VenuePosOrderStatus.Paid;
  return (
    <>
      <PosScroll>
        <SurfaceCard alignItems="center" gap={spacing.sm}>
          <YStack
            width={72}
            height={72}
            borderRadius={999}
            backgroundColor="$soft"
            alignItems="center"
            justifyContent="center"
          >
            <MaterialIcons name="check-circle" size={48} color={success} />
          </YStack>
          <Text
            testID="pos-receipt-received"
            fontSize={24}
            fontWeight="800"
            color="$color"
            role="heading"
          >
            {t('venueSmartPos.receipt.received', {
              vars: { amount: money(bill.paid_paise, symbol) },
            })}
          </Text>
        </SurfaceCard>
        <SurfaceCard gap={spacing.md} testID="pos-receipt">
          {bill.receipt ? (
            <YStack alignItems="center" gap={spacing.xs}>
              <Text fontSize={18} fontWeight="800" color="$color">
                {bill.receipt.venue_name}
              </Text>
              {bill.receipt.venue_area ? (
                <Text fontSize={13} color="$muted">
                  {bill.receipt.venue_area}
                </Text>
              ) : null}
              <Text fontSize={13} color="$muted">
                {bill.receipt.register_name}
              </Text>
            </YStack>
          ) : null}
          <Text fontSize={15} fontWeight="700" color="$color">
            {billTitle(t, bill)}
          </Text>
          <BillLines bill={bill} symbol={symbol} />
          <BillTotals bill={bill} symbol={symbol} />
          <Payments bill={bill} symbol={symbol} />
        </SurfaceCard>
        {paid && isOn(VENUE_SMART_FLAGS.POS_REFUNDS) ? (
          <RefundSection
            venueId={venueId}
            bill={bill}
            onBill={(next) => setBill({ ...bill, ...next })}
          />
        ) : null}
      </PosScroll>
      <PosFooter>
        <XStack gap={spacing.sm}>
          <YStack flex={1}>
            <DuncitButton
              testID="pos-receipt-share"
              label={t('venueSmartPos.receipt.share')}
              variant="outline"
              tone="neutral"
              size="lg"
              fullWidth
              onPress={() =>
                fireAndForget(
                  Share.share({ message: receiptText(t, bill), title: billTitle(t, bill) }),
                )
              }
            />
          </YStack>
          <YStack flex={1}>
            <DuncitButton
              testID="pos-receipt-new"
              label={t('venueSmartPos.receipt.newBill')}
              size="lg"
              fullWidth
              onPress={backToPos}
            />
          </YStack>
        </XStack>
      </PosFooter>
    </>
  );
}

/** Venue Smart POS: the receipt of a paid bill to share, and its refunds. */
export function PosReceiptScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartPosReceipt'>>();
  return (
    <PosPage title={t('venueSmartPos.receipt.title')} testID="venue-smart-pos-receipt-screen">
      {(venueId) => <ReceiptBody venueId={venueId} orderId={params.orderId} />}
    </PosPage>
  );
}

function ReceiptBody({ venueId, orderId }: Readonly<{ venueId: string; orderId: string }>) {
  const bill = useBill(orderId, 'receipt');
  return (
    <PosStates load={bill} testID="pos-receipt">
      {(data) => <ReceiptView venueId={venueId} bill={data} setBill={bill.setData} />}
    </PosStates>
  );
}
