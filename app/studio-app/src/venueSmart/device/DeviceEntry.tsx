import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { useDeviceSessionStore } from './deviceSession.store';
import type { DeviceStackParamList } from './routes';

/**
 * Venue Studio's signed-out way into device mode: "Use as a venue device",
 * over the top of the sign-in hero (AuthScaffold places it). After
 * the owner unpaired this phone, or its session ended, it says so once, with a
 * way to pair it again.
 */
export function DeviceEntry() {
  const { t } = useStudioCopy();
  const { color } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<DeviceStackParamList>>();
  const ended = useDeviceSessionStore((s) => s.ended);
  const dismiss = useDeviceSessionStore((s) => s.dismissEnded);
  const label = t('venueSmart.device.entry');
  const pair = () => navigation.navigate('PairDevice');

  return (
    <>
      <XStack
        testID="device-entry"
        role="button"
        aria-label={label}
        tabIndex={0}
        onPress={pair}
        minHeight={44}
        gap={8}
        paddingHorizontal={12}
        borderRadius={radii.pill}
        alignItems="center"
        backgroundColor="$surface"
        borderWidth={1}
        borderColor="$cardBorder"
        pressStyle={PRESS_STYLE.surface}
      >
        <MaterialIcons name="point-of-sale" size={20} color={color} />
        <Text fontSize={14} fontWeight="600" color="$color">
          {label}
        </Text>
      </XStack>
      <ConfirmDialog
        testID="device-ended"
        open={ended}
        title={t('venueSmart.device.ended.title')}
        message={t('venueSmart.device.ended.body')}
        confirmLabel={t('venueSmart.device.ended.pairAgain')}
        cancelLabel={t('venueSmart.device.ended.close')}
        onConfirm={() => {
          dismiss();
          pair();
        }}
        onCancel={dismiss}
      />
    </>
  );
}
