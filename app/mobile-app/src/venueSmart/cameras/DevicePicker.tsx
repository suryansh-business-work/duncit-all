import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { ChoiceRows } from '../devices/ChoiceRows';
import { DEVICE_ROLE_COPY } from '../devices/deviceRoles';
import { ActionError, LoadStates } from '../devices/LoadStates';
import { useDevices } from '../devices/useDevices';

interface Props {
  venueId: string;
  /** "Which phone films?" for a phone camera, "Which device runs it?" for a network one. */
  labelKey: string;
  value: string;
  onChange: (deviceId: string) => void;
  error?: string;
}

/**
 * Picks the venue's camera phone or AI processor that films or runs the
 * camera. With none paired yet it says so and opens Phones and tablets.
 */
export function DevicePicker({ venueId, labelKey, value, onChange, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const devices = useDevices(venueId);
  const options = (devices.data?.local_ai ?? []).map((device) => ({
    value: device.id,
    label: device.name,
    hint: t(DEVICE_ROLE_COPY[device.role].labelKey),
    icon: DEVICE_ROLE_COPY[device.role].icon,
  }));

  if (devices.off) {
    return (
      <Text testID="venue-smart-camera-devices-off" fontSize={14} color="$muted">
        {t('venueSmartCameras.cameras.form.devicesOff')}
      </Text>
    );
  }
  return (
    <LoadStates state={devices} testID="venue-smart-camera-devices">
      {options.length === 0 ? (
        <YStack gap={10} testID="venue-smart-camera-no-devices">
          <Text fontSize={14} color="$color">
            {t('venueSmartCameras.cameras.form.noDevices')}
          </Text>
          <DuncitButton
            testID="venue-smart-camera-pair"
            label={t('venueSmartCameras.devices.add')}
            variant="outline"
            onPress={() => navigation.navigate('VenueSmartDevices')}
          />
        </YStack>
      ) : (
        <ChoiceRows
          testID="venue-smart-camera-device"
          label={t(labelKey)}
          options={options}
          value={value || null}
          onChange={onChange}
        />
      )}
      <ActionError message={error} testID="venue-smart-camera-device-error" />
    </LoadStates>
  );
}
