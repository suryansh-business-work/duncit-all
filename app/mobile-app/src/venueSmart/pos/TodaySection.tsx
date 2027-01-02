import { useCallback } from 'react';
import { Text, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueSalesMethod, type VsPosTodayQuery } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { money } from './money';
import { MoneyRow, SectionTitle } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosTodayDocument } from './settingsQueries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

type Summary = VsPosTodayQuery['venueTodaySummary'];
type Translate = ReturnType<typeof useTranslation>['t'];

const methodName = (t: Translate, method: VenueSalesMethod) =>
  t(method === VenueSalesMethod.Qr ? 'venueSmartPos.today.QR' : `venueSmartPos.method.${method}`);

function Today({ summary }: Readonly<{ summary: Summary }>) {
  const { t } = useTranslation();
  const pct = summary.vs_previous_pct;
  const average = summary.average_order_paise;
  return (
    <YStack gap={16}>
      <SurfaceCard gap={8} testID="pos-today-sales">
        <YStack testID="pos-today-total" gap={4}>
          <Text fontSize={13} color="$muted">
            {t('venueSmartPos.today.total')}
          </Text>
          <Text fontSize={32} fontWeight="800" color="$color">
            {money(summary.total_paise)}
          </Text>
        </YStack>
        <Text testID="pos-today-compare" fontSize={13} color="$muted">
          {pct === null
            ? t('venueSmartPos.today.noCompare')
            : t('venueSmartPos.today.vsYesterday', { vars: { pct: Math.round(pct) } })}
        </Text>
      </SurfaceCard>
      <SurfaceCard gap={8} testID="pos-today-bills">
        <MoneyRow label={t('venueSmartPos.today.paidOrders')} value={String(summary.paid_orders)} />
        {average === null ? null : (
          <MoneyRow
            testID="pos-today-average"
            label={t('venueSmartPos.today.average')}
            value={money(average)}
          />
        )}
      </SurfaceCard>
      <SurfaceCard gap={8} testID="pos-today-waiting">
        <MoneyRow label={t('venueSmartPos.today.openBills')} value={String(summary.open_bills)} />
        <MoneyRow label={t('venueSmartPos.today.heldBills')} value={String(summary.held_bills)} />
        <MoneyRow
          label={t('venueSmartPos.today.refundsWaiting')}
          value={String(summary.refunds_waiting)}
        />
      </SurfaceCard>
      <SurfaceCard gap={8} testID="pos-today-methods">
        <SectionTitle>{t('venueSmartPos.today.byMethod')}</SectionTitle>
        {summary.by_method.length === 0 ? (
          <Text testID="pos-today-no-sales" fontSize={15} color="$muted">
            {t('venueSmartPos.today.noSales')}
          </Text>
        ) : null}
        {summary.by_method.map((row) => (
          <MoneyRow
            key={row.method}
            testID={`pos-today-method-${row.method}`}
            label={t('venueSmartPos.today.methodCount', {
              vars: { method: methodName(t, row.method), count: row.count },
            })}
            value={money(row.paise)}
          />
        ))}
      </SurfaceCard>
    </YStack>
  );
}

/** POS settings › Today: sales so far, the bills still open or on hold, and how guests paid. */
export function TodaySection({ venueId }: Readonly<{ venueId: string }>) {
  const request = usePosRequest();
  const fetcher = useCallback(
    async () => (await request(VsPosTodayDocument, { venue_id: venueId })).venueTodaySummary,
    [request, venueId],
  );
  const today = usePosLoad(fetcher, 'settingsToday');
  return (
    <PosStates load={today} testID="pos-settings-today">
      {(summary) => <Today summary={summary} />}
    </PosStates>
  );
}
