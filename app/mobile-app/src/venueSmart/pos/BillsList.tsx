import { useCallback, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { EmptyState } from '@/components/EmptyState';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenuePosOrderStatus, type VsPosBillsQuery } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { billTitle, typeLabel } from './billText';
import { ChoiceChips } from './ChoiceChips';
import { money } from './money';
import { usePosNav } from './posNav';
import { SectionTitle } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosBillsDocument } from './queries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import { useReloadOnFocus } from './useReloadOnFocus';

type Tab = VenuePosOrderStatus.Open | VenuePosOrderStatus.Held;
type Bills = VsPosBillsQuery['venuePosOrders'];

function BillRows({ bills }: Readonly<{ bills: Bills }>) {
  const { t } = useTranslation();
  const navigation = usePosNav();
  if (bills.items.length === 0) {
    return (
      <EmptyState
        testID="pos-bills-empty"
        icon="receipt-long"
        title={t('venueSmartPos.home.noBills')}
      />
    );
  }
  return (
    <YStack gap={10}>
      {bills.items.map((bill) => {
        const title = billTitle(t, bill);
        const part = bill.due_paise < bill.total_paise;
        return (
          <SurfaceCard
            key={bill.id}
            testID={`pos-bill-${bill.id}`}
            role="button"
            aria-label={t('venueSmartPos.home.openBill', { vars: { bill: title } })}
            tabIndex={0}
            onPress={() => navigation.navigate('VenueSmartPosBill', { orderId: bill.id })}
            minHeight={64}
          >
            <XStack alignItems="center" gap={12}>
              <YStack flex={1} gap={2}>
                <Text fontSize={16} fontWeight="700" color="$color">
                  {title}
                </Text>
                <Text fontSize={13} color="$muted">
                  {part
                    ? t('venueSmartPos.home.stillDue', { vars: { amount: money(bill.due_paise) } })
                    : typeLabel(t, bill.type)}
                </Text>
              </YStack>
              <Text fontSize={17} fontWeight="800" color="$color">
                {money(bill.total_paise)}
              </Text>
            </XStack>
          </SurfaceCard>
        );
      })}
    </YStack>
  );
}

/** The bills still open or on hold; tap one to carry on with it. */
export function BillsList({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const [tab, setTab] = useState<Tab>(VenuePosOrderStatus.Open);
  const fetcher = useCallback(
    async () =>
      (await request(VsPosBillsDocument, { venue_id: venueId, status: tab })).venuePosOrders,
    [request, venueId, tab],
  );
  const bills = usePosLoad(fetcher, 'bills');
  useReloadOnFocus(bills.reload);
  const counts = bills.data?.counts;
  return (
    <YStack gap={12}>
      <SectionTitle>{t('venueSmartPos.home.bills')}</SectionTitle>
      <ChoiceChips
        testID="pos-bills-tab"
        label={t('venueSmartPos.home.bills')}
        choices={[
          {
            value: VenuePosOrderStatus.Open,
            label: t('venueSmartPos.home.openTab', { vars: { count: counts?.open ?? 0 } }),
          },
          {
            value: VenuePosOrderStatus.Held,
            label: t('venueSmartPos.home.heldTab', { vars: { count: counts?.held ?? 0 } }),
          },
        ]}
        picked={[tab]}
        onPick={setTab}
      />
      <PosStates load={bills} testID="pos-bills">
        {(data) => <BillRows bills={data} />}
      </PosStates>
    </YStack>
  );
}
