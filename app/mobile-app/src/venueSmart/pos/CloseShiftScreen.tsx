import { useCallback, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { z } from 'zod';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { VenueShiftStatus, type VsPosShiftFragment } from '@/generated/graphql/graphql';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import { useBackToPosHome } from '@/venueSmart/pos/useBackToPosHome';
import type { RootStackParamList } from '@/navigation/types';

import { requiredRupees } from './amountRules';
import { toPaise } from './money';
import { VsPosCloseShiftDocument } from './mutations';
import { forgetTill, pendingSales } from './offline/offlineBox';
import { updateOfflineBox, useOfflineBox } from './offline/offlineStore';
import { useOfflineMode } from './offline/useOfflineSync';
import { ErrorLine } from './PosBits';
import { PosFooter, PosPage, PosScroll } from './PosPage';
import { PosStates } from './PosStates';
import { VsPosShiftDocument } from './queries';
import { ShareShift } from './ShareShift';
import { closedDifference, countedDifference, expectedCash } from './shiftMath';
import { Difference, ShiftSummary, UnsyncedNote } from './ShiftSummary';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import { usePosWrite } from './usePosWrite';

/** A shift's close note (POS_LIMITS.note). */
const NOTE_MAX = 300;

type Values = { counted: string; note: string };

interface ViewProps {
  venueId: string;
  shift: VsPosShiftFragment;
  setShift: (next: VsPosShiftFragment) => void;
}

function CloseView({ venueId, shift, setShift }: Readonly<ViewProps>) {
  const { t } = useTranslation();
  const backToPos = useBackToPosHome();
  const request = usePosRequest();
  const write = usePosWrite('closeShift');
  const [confirming, setConfirming] = useState(false);
  const mode = useOfflineMode();
  const unsynced = pendingSales(useOfflineBox(venueId, mode.enabled).box, shift.register_id);
  const schema = useMemo(
    () =>
      z.object({
        counted: requiredRupees(t),
        note: z
          .string()
          .trim()
          .max(NOTE_MAX, { error: t('venueSmartPos.common.tooLong', { vars: { max: NOTE_MAX } }) }),
      }),
    [t],
  );
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { counted: '', note: '' },
  });
  const counted = useWatch({ control, name: 'counted' });
  const expected = expectedCash(shift);
  const difference = countedDifference(expected, counted);
  const closed = shift.status === VenueShiftStatus.Closed;

  const close = handleSubmit((values) =>
    write.run(
      `close:${shift.id}:${values.counted}`,
      () =>
        request(VsPosCloseShiftDocument, {
          input: {
            shift_id: shift.id,
            counted_cash_paise: toPaise(values.counted),
            unsynced_offline_count: unsynced,
            note: values.note,
          },
        }),
      (data) => {
        setShift(data.closeVenueShift);
        // The till is closed: no more offline sales on it; unsent ones still sync.
        if (mode.enabled)
          fireAndForget(updateOfflineBox(venueId, (box) => forgetTill(box, shift.register_id)));
      },
    ),
  );

  return (
    <>
      <PosScroll>
        <ShiftSummary shift={shift} expected={expected} />
        <UnsyncedNote closed={closed} count={closed ? shift.unsynced_offline_at_close : unsynced} />
        {closed ? (
          <Difference testID="pos-close-result" paise={closedDifference(shift)} />
        ) : (
          <YStack gap={12}>
            <FormTextField
              control={control}
              name="counted"
              label={t('venueSmartPos.close.counted')}
              hint={t('venueSmartPos.close.countedHint')}
              keyboardType="number-pad"
              digitsOnly
              required
            />
            {difference === null ? null : (
              <Difference testID="pos-close-difference" paise={difference} />
            )}
            <FormTextField
              control={control}
              name="note"
              label={t('venueSmartPos.close.note')}
              maxLength={NOTE_MAX}
            />
            {/* The figures so far, shareable before the drawer is closed. */}
            <ShareShift shift={shift} testID="pos-close-share" soft />
          </YStack>
        )}
      </PosScroll>
      <PosFooter>
        <ErrorLine testID="pos-close-error" message={write.error} />
        {closed ? (
          <>
            <ShareShift shift={shift} testID="pos-close-share" soft />
            <DuncitButton
              testID="pos-close-done"
              label={t('venueSmartPos.common.done')}
              size="lg"
              fullWidth
              onPress={backToPos}
            />
          </>
        ) : (
          <DuncitButton
            testID="pos-close-submit"
            label={t('venueSmartPos.close.submit')}
            size="lg"
            fullWidth
            loading={write.busy !== null}
            onPress={() => setConfirming(true)}
          />
        )}
      </PosFooter>
      <ConfirmDialog
        open={confirming}
        testID="pos-close-confirm"
        title={t('venueSmartPos.close.confirmTitle')}
        message={t('venueSmartPos.close.confirmBody')}
        confirmLabel={t('venueSmartPos.close.submit')}
        cancelLabel={t('venueSmartPos.common.cancel')}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          fireAndForget(close());
        }}
      />
    </>
  );
}

/** Venue Smart POS: count the drawer and close the shift. */
export function CloseShiftScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartPosCloseShift'>>();
  return (
    <PosPage title={t('venueSmartPos.close.title')} testID="venue-smart-pos-close-shift-screen">
      {(venueId) => <CloseBody venueId={venueId} shiftId={params.shiftId} />}
    </PosPage>
  );
}

function CloseBody({ venueId, shiftId }: Readonly<{ venueId: string; shiftId: string }>) {
  const request = usePosRequest();
  const fetcher = useCallback(
    async () => (await request(VsPosShiftDocument, { id: shiftId })).venueShift,
    [request, shiftId],
  );
  const shift = usePosLoad(fetcher, 'shift');
  return (
    <PosStates load={shift} testID="pos-close">
      {(data) => <CloseView venueId={venueId} shift={data} setShift={shift.setData} />}
    </PosStates>
  );
}
