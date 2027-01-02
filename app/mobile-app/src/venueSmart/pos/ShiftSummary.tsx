import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosShiftFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { money } from './money';
import { MoneyRow, SectionTitle } from './PosBits';
import { differenceKey, shiftTotals } from './shiftMath';

/** The drawer's result: it matches, is short or has extra. */
export function Difference({ paise, testID }: Readonly<{ paise: number; testID: string }>) {
  const { t } = useTranslation();
  return (
    <Text
      testID={testID}
      fontSize={17}
      fontWeight="700"
      color={paise < 0 ? '$danger' : '$success'}
      aria-live="polite"
    >
      {t(differenceKey(paise), { vars: { amount: money(Math.abs(paise)) } })}
    </Text>
  );
}

/**
 * Offline sales not synced yet: before closing, how many this phone still
 * holds; once closed, how many the till reported at close. Nothing when none.
 */
export function UnsyncedNote({ count, closed }: Readonly<{ count: number; closed: boolean }>) {
  const { t } = useTranslation();
  if (count === 0) return null;
  return (
    <Text
      testID={closed ? 'pos-close-unsynced-at-close' : 'pos-close-unsynced'}
      role="alert"
      fontSize={14}
      color="$danger"
    >
      {t(closed ? 'venueSmartPos.close.unsyncedAtClose' : 'venueSmartPos.close.unsynced', {
        vars: { count },
      })}
    </Text>
  );
}

/** The shift's takings by method, any UPI still waiting, and what the drawer should hold. */
export function ShiftSummary({
  shift,
  expected,
}: Readonly<{ shift: VsPosShiftFragment; expected: number }>) {
  const { t } = useTranslation();
  const totals = shiftTotals(shift);
  return (
    <>
      <SurfaceCard gap={8} testID="pos-close-takings">
        <SectionTitle>{t('venueSmartPos.summary.title')}</SectionTitle>
        <MoneyRow
          label={t('venueSmartPos.close.paidBills', { vars: { count: shift.order_count } })}
          value={money(totals.total_paise)}
          strong
        />
        <MoneyRow label={t('venueSmartPos.method.UPI')} value={money(totals.upi_paise)} />
        <MoneyRow label={t('venueSmartPos.method.CASH')} value={money(totals.cash_paise)} />
        <MoneyRow label={t('venueSmartPos.method.CARD')} value={money(totals.card_paise)} />
        {shift.pending_upi > 0 ? (
          <Text testID="pos-close-pending" fontSize={14} color="$muted">
            {t('venueSmartPos.close.pendingUpi', { vars: { count: shift.pending_upi } })}
          </Text>
        ) : null}
      </SurfaceCard>
      <SurfaceCard gap={8} testID="pos-close-drawer">
        <SectionTitle>{t('venueSmartPos.close.drawer')}</SectionTitle>
        <MoneyRow
          label={t('venueSmartPos.close.opening')}
          value={money(shift.opening_cash_paise)}
        />
        <MoneyRow label={t('venueSmartPos.close.cashSales')} value={money(totals.cash_paise)} />
        {totals.cash_refunds_paise > 0 ? (
          <MoneyRow
            testID="pos-close-cash-refunds"
            label={t('venueSmartPos.close.cashRefunds')}
            value={`−${money(totals.cash_refunds_paise)}`}
          />
        ) : null}
        <MoneyRow
          testID="pos-close-expected"
          label={t('venueSmartPos.close.expected')}
          value={money(expected)}
          strong
        />
      </SurfaceCard>
    </>
  );
}
