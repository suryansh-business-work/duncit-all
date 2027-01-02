import { useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenuePosOrderStatus, type VsPosBillFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { ApprovalDialog } from './ApprovalDialog';
import { BillActions, type BillDialog } from './BillActions';
import { BillFooter } from './BillFooter';
import { BillNote } from './BillNote';
import { BillLines, BillTotals } from './BillSummary';
import { billTitle, statusLabel, typeLabel } from './billText';
import { money } from './money';
import { PosFooter, PosPage, PosScroll } from './PosPage';
import { PosStates } from './PosStates';
import { useBill, type PosBillView } from './useBill';
import { usePosWrite } from './usePosWrite';

interface ViewProps {
  venueId: string;
  bill: PosBillView;
  setBill: (next: PosBillView) => void;
}

/** The bill: what was rung up and its money, with the one next step at the bottom. */
function BillView({ venueId, bill, setBill }: Readonly<ViewProps>) {
  const { t } = useTranslation();
  const write = usePosWrite('bill');
  const [dialog, setDialog] = useState<BillDialog>(null);
  const [sentNote, setSentNote] = useState(false);
  const symbol = bill.receipt?.currency_symbol;
  const apply = (next: VsPosBillFragment) => setBill({ ...bill, ...next });
  return (
    <>
      <PosScroll>
        <SurfaceCard gap={spacing.md} testID="pos-bill">
          <YStack gap={spacing.xs}>
            <Text fontSize={20} fontWeight="800" color="$color" role="heading">
              {billTitle(t, bill)}
            </Text>
            <Text fontSize={14} color="$muted">
              {t(bill.guests > 1 ? 'venueSmartPos.bill.kindGuests' : 'venueSmartPos.bill.kind', {
                vars: {
                  type: typeLabel(t, bill.type),
                  status: statusLabel(t, bill.status),
                  count: bill.guests,
                },
              })}
            </Text>
          </YStack>
          <BillLines bill={bill} symbol={symbol} />
          <BillNote bill={bill} write={write} onBill={apply} />
          <BillTotals bill={bill} symbol={symbol} />
        </SurfaceCard>
        {bill.status === VenuePosOrderStatus.Void ? (
          <Text testID="pos-bill-void" fontSize={15} color="$danger">
            {t('venueSmartPos.bill.voided', { vars: { reason: bill.void_reason ?? '' } })}
          </Text>
        ) : null}
        {bill.pending_paise > 0 ? (
          <Text testID="pos-bill-pending" fontSize={14} color="$muted">
            {t('venueSmartPos.bill.upiWaiting', {
              vars: { amount: money(bill.pending_paise, symbol) },
            })}
          </Text>
        ) : null}
        {sentNote ? (
          <Text testID="pos-bill-sent-note" fontSize={14} color="$success" aria-live="polite">
            {t('venueSmartPos.bill.sentNote')}
          </Text>
        ) : null}
      </PosScroll>
      <PosFooter>
        <BillFooter
          bill={bill}
          symbol={symbol}
          write={write}
          onBill={apply}
          onSent={() => setSentNote(true)}
          onMore={() => setDialog('more')}
        />
      </PosFooter>
      <BillActions
        venueId={venueId}
        bill={bill}
        write={write}
        dialog={dialog}
        setDialog={setDialog}
        onBill={apply}
      />
      <ApprovalDialog venueId={venueId} write={write} />
    </>
  );
}

/** Venue Smart POS: one bill. */
export function PosBillScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartPosBill'>>();
  return (
    <PosPage title={t('venueSmartPos.bill.title')} testID="venue-smart-pos-bill-screen">
      {(venueId) => <BillBody venueId={venueId} orderId={params.orderId} />}
    </PosPage>
  );
}

function BillBody({ venueId, orderId }: Readonly<{ venueId: string; orderId: string }>) {
  const bill = useBill(orderId, 'bill');
  return (
    <PosStates load={bill} testID="pos-bill">
      {(data) => <BillView venueId={venueId} bill={data} setBill={bill.setData} />}
    </PosStates>
  );
}
