import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { BillsList } from './BillsList';
import { NewBillDialog } from './NewBillDialog';
import { OfflineCounter } from './offline/OfflineCounter';
import { useKeepTill } from './offline/useKeepTill';
import { useOfflineMode } from './offline/useOfflineSync';
import { usePosNav } from './posNav';

interface Props {
  venueId: string;
  register: VsPosRegisterFragment;
  shiftId: string;
}

/** An open till: New bill (the one main action), the bills still open, and Close shift; offline, cash sales only. */
export function ShiftPanel({ venueId, register, shiftId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { success, onPrimary } = useThemeColors();
  const navigation = usePosNav();
  const [starting, setStarting] = useState(false);
  const mode = useOfflineMode();
  useKeepTill(venueId, register, mode);
  if (mode.offline) return <OfflineCounter venueId={venueId} registerId={register.id} />;
  return (
    <YStack gap={16}>
      <SurfaceCard testID="pos-shift" gap={12}>
        <XStack alignItems="center" gap={8}>
          <MaterialIcons name="check-circle" size={20} color={success} />
          <Text flex={1} fontSize={16} fontWeight="700" color="$color">
            {t('venueSmartPos.shift.openOn', { vars: { register: register.name } })}
          </Text>
        </XStack>
        <DuncitButton
          testID="pos-new-bill"
          label={t('venueSmartPos.home.newBill')}
          size="lg"
          fullWidth
          elevated
          icon={<MaterialIcons name="add" size={22} color={onPrimary} />}
          onPress={() => setStarting(true)}
        />
      </SurfaceCard>
      <BillsList venueId={venueId} />
      <DuncitButton
        testID="pos-close-shift"
        label={t('venueSmartPos.shift.close')}
        variant="outline"
        tone="neutral"
        fullWidth
        onPress={() => navigation.navigate('VenueSmartPosCloseShift', { shiftId })}
      />
      <NewBillDialog
        open={starting}
        venueId={venueId}
        registerId={register.id}
        onClose={() => setStarting(false)}
      />
    </YStack>
  );
}
