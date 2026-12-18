import { useCallback, useState } from 'react';
import { YStack } from 'tamagui';

import { EmptyState } from '@/components/EmptyState';
import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceChips } from './ChoiceChips';
import { OfflineCounter, OfflineNote } from './offline/OfflineCounter';
import { useOfflineMode, useOfflineSync } from './offline/useOfflineSync';
import { OpenShiftCard } from './OpenShiftCard';
import { usePosNav } from './posNav';
import { PosStates } from './PosStates';
import { VsPosRegistersDocument } from './queries';
import { ShiftPanel } from './ShiftPanel';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import { useReloadOnFocus } from './useReloadOnFocus';

interface TillProps {
  venueId: string;
  registers: readonly VsPosRegisterFragment[];
  reload: () => Promise<void>;
}

/** The till being worked: its shift when one is open, else "Start your shift". */
function Till({ venueId, registers, reload }: Readonly<TillProps>) {
  const { t } = useTranslation();
  const navigation = usePosNav();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const register =
    registers.find((item) => item.id === pickedId) ??
    registers.find((item) => item.open_shift_id) ??
    registers[0];
  if (!register) {
    return (
      <EmptyState
        testID="pos-no-register"
        icon="point-of-sale"
        title={t('venueSmartPos.home.noRegister')}
        hint={t('venueSmartPos.home.noRegisterHint')}
        actionLabel={t('venueSmartPos.home.openSettings')}
        onAction={() => navigation.navigate('VenueSmartPosSettings')}
        actionTestID="pos-open-settings"
      />
    );
  }
  return (
    <YStack gap={16}>
      {registers.length > 1 ? (
        <ChoiceChips
          testID="pos-register"
          label={t('venueSmartPos.home.register')}
          choices={registers.map((item) => ({ value: item.id, label: item.name }))}
          picked={[register.id]}
          onPick={setPickedId}
        />
      ) : null}
      {register.open_shift_id ? (
        <ShiftPanel venueId={venueId} register={register} shiftId={register.open_shift_id} />
      ) : (
        <OpenShiftCard venueId={venueId} register={register} onOpened={reload} />
      )}
    </YStack>
  );
}

/** The POS tab's content for the picked venue, with the offline sales still to sync. */
export function PosHome({ venueId }: Readonly<{ venueId: string }>) {
  const request = usePosRequest();
  const fetcher = useCallback(async () => {
    const data = await request(VsPosRegistersDocument, { venue_id: venueId });
    return data.venueRegisters.filter((register) => register.active);
  }, [request, venueId]);
  const registers = usePosLoad(fetcher, 'registers');
  useReloadOnFocus(registers.reload);
  const mode = useOfflineMode();
  const sync = useOfflineSync(venueId, mode);
  // Offline, the tills cannot load: the till kept on this phone still takes cash.
  const kept = mode.offline && registers.problem === 'failed' ? sync.box.till : null;
  return (
    <>
      <OfflineNote sync={sync} />
      {kept ? (
        <OfflineCounter venueId={venueId} registerId={kept.register_id} />
      ) : (
        <PosStates load={registers} testID="pos-registers">
          {(list) => <Till venueId={venueId} registers={list} reload={registers.reload} />}
        </PosStates>
      )}
    </>
  );
}
