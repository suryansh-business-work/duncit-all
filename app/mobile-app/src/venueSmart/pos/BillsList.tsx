import { useCallback, useState } from 'react';
import {
  VENUE_POS_BILL_PERIODS,
  VENUE_POS_BILLS_PAGE,
  VENUE_POS_SEARCH_MAX,
  venuePosBillsSince,
  venuePosPeriodKey,
  type VenuePosBillPeriod,
} from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { EmptyState } from '@/components/EmptyState';
import { VenuePosOrderStatus, type VsPosBillsQuery } from '@/generated/graphql/graphql';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTranslation } from '@/hooks/useTranslation';

import { BillRows } from './BillRows';
import { isLiveBill } from './billText';
import { ChoiceChips } from './ChoiceChips';
import { SectionTitle } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosBillsDocument } from './queries';
import { SearchBox } from './SearchBox';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import { useReloadOnFocus } from './useReloadOnFocus';

type Counts = VsPosBillsQuery['venuePosOrders']['counts'];

/** The tabs, each with its words and which count it shows. */
const TABS = [
  { status: VenuePosOrderStatus.Open, key: 'venueSmartPos.home.openTab', count: 'open' },
  { status: VenuePosOrderStatus.Held, key: 'venueSmartPos.home.heldTab', count: 'held' },
  { status: VenuePosOrderStatus.Paid, key: 'venueSmartPos.home.paidTab', count: 'paid' },
  { status: VenuePosOrderStatus.Void, key: 'venueSmartPos.home.voidTab', count: 'void' },
] as const satisfies readonly { status: VenuePosOrderStatus; key: string; count: keyof Counts }[];

interface BillsFilter {
  status: VenuePosOrderStatus;
  period: VenuePosBillPeriod;
  search: string;
}

/** One tab's newest bills with every tab's count, read again when the filter changes or the screen comes back. */
function useBills(venueId: string, { status, period, search }: BillsFilter) {
  const request = usePosRequest();
  const fetcher = useCallback(
    async () =>
      (
        await request(VsPosBillsDocument, {
          venue_id: venueId,
          status,
          search: search || null,
          since: venuePosBillsSince(period, new Date()),
          page_size: VENUE_POS_BILLS_PAGE,
        })
      ).venuePosOrders,
    [request, venueId, status, period, search],
  );
  const bills = usePosLoad(fetcher, 'bills');
  useReloadOnFocus(bills.reload);
  return bills;
}

/** The till's bills: open, on hold, paid and cancelled, with a search; a paid one opens to its receipt and refund. */
export function BillsList({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<VenuePosOrderStatus>(VenuePosOrderStatus.Open);
  const [period, setPeriod] = useState<VenuePosBillPeriod>('TODAY');
  const [typed, setTyped] = useState('');
  const search = useDebouncedValue(typed.trim());
  const bills = useBills(venueId, { status, period, search });
  const counts = bills.data?.counts;
  return (
    <YStack gap={12}>
      <SectionTitle>{t('venueSmartPos.home.bills')}</SectionTitle>
      <ChoiceChips
        testID="pos-bills-tab"
        label={t('venueSmartPos.home.bills')}
        choices={TABS.map((tab) => ({
          value: tab.status,
          label: t(tab.key, { vars: { count: counts?.[tab.count] ?? 0 } }),
        }))}
        picked={[status]}
        onPick={setStatus}
      />
      {isLiveBill(status) ? null : (
        <ChoiceChips
          testID="pos-bills-period"
          segmented
          label={t('venueSmartPos.home.periodLabel')}
          choices={VENUE_POS_BILL_PERIODS.map((value) => ({
            value,
            label: t(venuePosPeriodKey(value)),
          }))}
          picked={[period]}
          onPick={setPeriod}
        />
      )}
      <SearchBox
        testID="pos-bills-search"
        label={t('venueSmartPos.home.search')}
        placeholder={t('venueSmartPos.home.searchHint')}
        value={typed}
        onChange={setTyped}
        maxLength={VENUE_POS_SEARCH_MAX}
      />
      <PosStates load={bills} testID="pos-bills">
        {({ items, total }) =>
          items.length === 0 ? (
            <EmptyState
              testID="pos-bills-empty"
              icon="receipt-long"
              title={t(search ? 'venueSmartPos.home.noMatch' : 'venueSmartPos.home.noBills')}
            />
          ) : (
            <YStack gap={10}>
              <BillRows bills={items} />
              {total > items.length ? (
                <Text testID="pos-bills-latest" fontSize={13} color="$muted">
                  {t('venueSmartPos.home.latest', { vars: { shown: items.length, total } })}
                </Text>
              ) : null}
            </YStack>
          )
        }
      </PosStates>
    </YStack>
  );
}
