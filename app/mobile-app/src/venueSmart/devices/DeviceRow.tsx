import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { IconDisc } from '@/studio/components/IconDisc';

import { DEVICE_ROLE_COPY, type VenueSmartDevice } from './deviceRoles';

/** "Online", or when the device was last seen (or that it never was). */
function useSeenLine(device: VenueSmartDevice): string {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (device.online) return t('venueSmartCameras.devices.online');
  if (!device.last_seen_at) return t('venueSmartCameras.devices.neverSeen');
  return t('venueSmartCameras.devices.lastSeen', {
    vars: { time: formatDateTime(device.last_seen_at) },
  });
}

/**
 * One paired device: its icon, its name, what it does in plain words and a
 * green or grey dot for whether it is online. Tapping it opens its options.
 */
export function DeviceRow({
  device,
  onOpen,
}: Readonly<{ device: VenueSmartDevice; onOpen: (device: VenueSmartDevice) => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const role = DEVICE_ROLE_COPY[device.role];
  const seen = useSeenLine(device);
  return (
    <XStack
      testID={`venue-smart-device-${device.id}`}
      role="button"
      aria-label={`${device.name}, ${t(role.labelKey)}, ${seen}`}
      tabIndex={0}
      onPress={() => onOpen(device)}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={12}
      minHeight={56}
      paddingVertical={8}
    >
      <IconDisc name={role.icon} />
      <YStack flex={1} gap={2}>
        <Text fontSize={16} fontWeight="600" color="$color" numberOfLines={1}>
          {device.name}
        </Text>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {t(role.labelKey)}
        </Text>
      </YStack>
      <XStack alignItems="center" gap={8}>
        <YStack
          testID={`venue-smart-device-${device.id}-dot`}
          width={10}
          height={10}
          borderRadius={5}
          backgroundColor={device.online ? '$success' : '$borderColor'}
        />
        <Text fontSize={12} color="$muted" numberOfLines={1} maxWidth={120}>
          {seen}
        </Text>
      </XStack>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
