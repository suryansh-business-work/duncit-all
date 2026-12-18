import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import {
  VenuePosOrderStatus,
  VenuePosPaymentStatus,
  type VsPosBillFragment,
} from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { billTitle } from './billText';
import { money } from './money';
import { PayMethods, type PayStep } from './PayMethods';
import { PaymentDialogs } from './PaymentDialogs';
import { usePosNav } from './posNav';
import { PosPage, PosScroll } from './PosPage';
import { PosStates } from './PosStates';
import { SplitChooser } from './SplitChooser';
import { useBill, type PosBillView } from './useBill';
import { useSplit } from './useSplit';

interface PayViewProps {
  bill: PosBillView;
  setBill: (next: PosBillView) => void;
  reload: () => Promise<void>;
}

function PayView({ bill, setBill, reload }: Readonly<PayViewProps>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const navigation = usePosNav();
  const split = useSplit(bill);
  const [step, setStep] = useState<PayStep>(null);
  const due = bill.due_paise;
  const waiting = bill.payments.filter(
    (payment) => payment.status === VenuePosPaymentStatus.Pending,
  );

  useEffect(() => {
    if (bill.status === VenuePosOrderStatus.Paid)
      navigation.replace('VenueSmartPosReceipt', { orderId: bill.id });
  }, [bill.status, bill.id, navigation]);

  const onBill = (next: VsPosBillFragment) => {
    setStep(null);
    split.reset();
    setBill({ ...bill, ...next });
  };
  // A UPI QR left waiting holds its share of the bill: read the bill again so the next guest sees what is left.
  const closeStep = () => {
    setStep(null);
    if (step?.method !== 'UPI') return;
    split.reset();
    fireAndForget(reload());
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
      {split.shares.length > 0 ? <SplitChooser split={split} due={due} /> : null}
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
      {split.amount > 0 || (due === 0 && waiting.length === 0) ? (
        <PayMethods
          due={due}
          amount={split.amount}
          upi={isOn(VENUE_SMART_FLAGS.POS_UPI)}
          card={isOn(VENUE_SMART_FLAGS.POS_CARD)}
          onPick={(method) => setStep({ method, amount: split.amount, lineIds: split.lineIds })}
        />
      ) : null}
      <PaymentDialogs bill={bill} step={step} onClose={closeStep} onBill={onBill} />
    </PosScroll>
  );
}

/** Venue Smart POS: take payment on a bill (UPI, cash or card; part by part when splitting it equally, by amount or by item). */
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
      {(data) => <PayView bill={data} setBill={bill.setData} reload={bill.reload} />}
    </PosStates>
  );
}
