import { useMemo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { VENUE_SMART_FLAGS, venuePosOpeningChecks } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartDevicesDocument } from '../devices/queries';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { SectionTitle } from './PosBits';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/**
 * Before the till opens: whether the kitchen screen and counter devices are
 * online, and the printer and card machine this till is set up with. Only what
 * the venue uses is listed, and nothing here stops the till from opening.
 */
export function OpeningChecks({
  venueId,
  register,
}: Readonly<{ venueId: string; register: VsPosRegisterFragment }>) {
  const { t } = useTranslation();
  const { success, danger } = useThemeColors();
  const isOn = useVenueSmartFlags();
  const request = usePosRequest();
  const devicesOn = isOn(VENUE_SMART_FLAGS.DEVICES);
  const fetcher = useMemo(
    () =>
      devicesOn
        ? async () => (await request(VenueSmartDevicesDocument, { venue_id: venueId })).venueDevices
        : null,
    [devicesOn, request, venueId],
  );
  const devices = usePosLoad(fetcher, 'openChecks').data;
  const paired = devices ? [...devices.management, ...devices.local_ai] : [];
  const checks = venuePosOpeningChecks(t, paired, register.settings);
  if (checks.length === 0) return null;
  return (
    <YStack gap={8} testID="pos-open-checks">
      <SectionTitle>{t('venueSmartPos.checks.title')}</SectionTitle>
      {checks.map((check) => (
        <XStack key={check.key} testID={`pos-open-check-${check.key}`} alignItems="center" gap={8}>
          <MaterialIcons
            name={check.ok ? 'check-circle' : 'error-outline'}
            size={20}
            color={check.ok ? success : danger}
          />
          <Text flex={1} fontSize={15} color="$color">
            {check.label}
          </Text>
          <Text fontSize={14} fontWeight="600" color={check.ok ? '$muted' : '$danger'}>
            {check.detail}
          </Text>
        </XStack>
      ))}
      {checks.every((check) => check.ok) ? null : (
        <Text testID="pos-open-checks-note" fontSize={13} color="$muted">
          {t('venueSmartPos.checks.note')}
        </Text>
      )}
    </YStack>
  );
}
