import { useMemo, type ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import { VENUE_SMART_FLAGS, venuePosOpeningChecks, type VenuePosCheck } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';

import type { VsPosRegisterFragment } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { IconDisc } from '@/studio/components/IconDisc';

import { VenueSmartDevicesDocument } from '../devices/queries';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { SectionTitle } from './PosBits';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

const CHECK_ICON: Readonly<
  Record<VenuePosCheck['key'], ComponentProps<typeof MaterialIcons>['name']>
> = {
  kitchen: 'kitchen',
  counter: 'tablet-android',
  printer: 'print',
  card: 'credit-card',
};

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
      {checks.map((check, index) => (
        <XStack
          key={check.key}
          testID={`pos-open-check-${check.key}`}
          alignItems="center"
          gap={12}
          paddingVertical={8}
          borderTopWidth={index === 0 ? 0 : 1}
          borderColor="$borderColor"
        >
          <IconDisc name={CHECK_ICON[check.key]} />
          <Text flex={1} fontSize={15} color="$color">
            {check.label}
          </Text>
          <XStack
            flexShrink={1}
            alignItems="center"
            gap={8}
            paddingHorizontal={12}
            paddingVertical={8}
            borderRadius={999}
            backgroundColor="$soft"
          >
            <YStack
              width={8}
              height={8}
              borderRadius={999}
              backgroundColor={check.ok ? '$success' : '$danger'}
            />
            <Text fontSize={14} fontWeight="600" color="$color">
              {check.detail}
            </Text>
          </XStack>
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
