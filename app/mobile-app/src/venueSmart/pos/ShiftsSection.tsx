import { useCallback } from 'react';
import { venuePosShiftRows } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueShiftStatus, type VsPosShiftFragment } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { money } from './money';
import { MoneyRow } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosShiftsDocument } from './settingsQueries';
import { ShareShift } from './ShareShift';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** The latest shifts, as many as the web's Shifts tab reads. */
const SHIFT_LIMIT = 50;

/** One shift: its till, who ran it and when, what it took and how the drawer came out. */
function ShiftCard({ shift }: Readonly<{ shift: VsPosShiftFragment }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const rows = venuePosShiftRows(t, shift, {
    money: (paise) => money(paise),
    when: (iso) => formatDateTime(iso),
  });
  return (
    <SurfaceCard gap={6} testID={`pos-shift-${shift.id}`}>
      {shift.status === VenueShiftStatus.Open ? (
        <Text fontSize={13} fontWeight="700" color="$success">
          {t('venueSmartPos.shifts.open')}
        </Text>
      ) : null}
      {rows.map((row) => (
        <MoneyRow key={row.key} label={row.label} value={row.value} strong={row.key === 'total'} />
      ))}
      <ShareShift shift={shift} testID={`pos-shift-${shift.id}-share`} />
    </SurfaceCard>
  );
}

/** POS settings › Shifts: the venue's latest till shifts, newest first. */
export function ShiftsSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const fetcher = useCallback(
    async () =>
      (await request(VsPosShiftsDocument, { venue_id: venueId, limit: SHIFT_LIMIT })).venueShifts,
    [request, venueId],
  );
  const shifts = usePosLoad(fetcher, 'settingsShifts');
  return (
    <PosStates load={shifts} testID="pos-settings-shifts">
      {(list) => (
        <YStack gap={12}>
          {list.length === 0 ? (
            <Text testID="pos-settings-no-shifts" fontSize={15} color="$muted">
              {t('venueSmartPos.shifts.none')}
            </Text>
          ) : null}
          {list.map((shift) => (
            <ShiftCard key={shift.id} shift={shift} />
          ))}
        </YStack>
      )}
    </PosStates>
  );
}
