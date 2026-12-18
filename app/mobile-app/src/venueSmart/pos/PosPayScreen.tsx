import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { posSplitEqual } from '@duncit/venue-food/pos';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import {
  VenuePosOrderStatus,
  VenuePosPaymentStatus,
  type VsPosBillFragment,
} from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { billTitle } from './billText';
import { ChoiceChips } from './ChoiceChips';
import { money } from './money';
import { PayMethods, type PayStep } from './PayMethods';
import { PaymentDialogs } from './PaymentDialogs';
import { usePosNav } from './posNav';
import { PosPage, PosScroll } from './PosPage';
import { PosStates } from './PosStates';
import { useBill, type PosBillView } from './useBill';

/** Paying in equal parts: the whole, or one of 2, 3 or 4 shares. */
const SHARES = ['1', '2', '3', '4'] as const;
type Share = (typeof SHARES)[number];

/** What the first guest pays: the smallest of the equal shares (the last one takes the odd paise). */
const firstShare = (due: number, share: Share) => Math.min(...posSplitEqual(due, Number(share)));

function PayView({
  bill,
  setBill,
}: Readonly<{ bill: PosBillView; setBill: (next: PosBillView) => void }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const navigation = usePosNav();
  const [share, setShare] = useState<Share>('1');
  const [step, setStep] = useState<PayStep>(null);
  const due = bill.due_paise;
  const shares = SHARES.filter((count) => Number(count) <= Math.max(due, 1));
  const amount = firstShare(due, share);
  const waiting = bill.payments.filter(
    (payment) => payment.status === VenuePosPaymentStatus.Pending,
  );

  useEffect(() => {
    if (bill.status === VenuePosOrderStatus.Paid)
      navigation.replace('VenueSmartPosReceipt', { orderId: bill.id });
  }, [bill.status, bill.id, navigation]);

  const onBill = (next: VsPosBillFragment) => {
    setShare('1');
    setBill({ ...bill, ...next });
  };

  return (
    <PosScroll>
      <SurfaceCard alignItems="center" gap={4} testID="pos-pay-due">
        <Text fontSize={14} color="$muted">
          {t('venueSmartPos.pay.due')}
        </Text>
        <Text fontSize={36} fontWeight="800" color="$color">
          {money(due)}
        </Text>
        <Text fontSize={14} color="$muted">
          {billTitle(t, bill)}
        </Text>
      </SurfaceCard>
      {due > 0 && shares.length > 1 ? (
        <YStack gap={8}>
          <Text fontSize={15} fontWeight="700" color="$color">
            {t('venueSmartPos.pay.split')}
          </Text>
          <ChoiceChips
            testID="pos-pay-share"
            label={t('venueSmartPos.pay.split')}
            choices={shares.map((count) => ({
              value: count,
              label:
                count === '1'
                  ? t('venueSmartPos.pay.all')
                  : t('venueSmartPos.pay.share', {
                      vars: { count, amount: money(firstShare(due, count)) },
                    }),
            }))}
            picked={[share]}
            onPick={setShare}
          />
        </YStack>
      ) : null}
      {waiting.map((payment) => (
        <SurfaceCard
          key={payment.id}
          testID={`pos-pay-waiting-${payment.id}`}
          role="button"
          aria-label={t('venueSmartPos.pay.waiting', {
            vars: { amount: money(payment.amount_paise) },
          })}
          tabIndex={0}
          onPress={() =>
            setStep({ method: 'UPI', amount: payment.amount_paise, paymentId: payment.id })
          }
        >
          <Text fontSize={15} fontWeight="600" color="$color">
            {t('venueSmartPos.pay.waiting', { vars: { amount: money(payment.amount_paise) } })}
          </Text>
        </SurfaceCard>
      ))}
      {due > 0 || waiting.length === 0 ? (
        <PayMethods
          due={due}
          amount={amount}
          upi={isOn(VENUE_SMART_FLAGS.POS_UPI)}
          card={isOn(VENUE_SMART_FLAGS.POS_CARD)}
          onPick={(method) => setStep({ method, amount })}
        />
      ) : null}
      <PaymentDialogs bill={bill} step={step} onClose={() => setStep(null)} onBill={onBill} />
    </PosScroll>
  );
}

/** Venue Smart POS: take payment on a bill (UPI, cash or card; part by part when splitting). */
export function PosPayScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartPosPay'>>();
  return (
    <PosPage title={t('venueSmartPos.pay.title')} testID="venue-smart-pos-pay-screen">
      {() => <PayBody orderId={params.orderId} />}
    </PosPage>
  );
}

function PayBody({ orderId }: Readonly<{ orderId: string }>) {
  const bill = useBill(orderId, 'payBill');
  return (
    <PosStates load={bill} testID="pos-pay">
      {(data) => <PayView bill={data} setBill={bill.setData} />}
    </PosStates>
  );
}
