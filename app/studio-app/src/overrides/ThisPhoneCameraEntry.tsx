import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useVenueSmartFlags } from '@/venueSmart/shared/useVenueSmartFlags';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';

/*
  What `@/venueSmart/cameras/ThisPhoneCameraEntry` means inside Venue Studio
  (metro, jest and tsconfig point that one specifier here): under "This phone"
  in Add a camera, the way into the camera runtime — "Count with this phone" —
  instead of the Duncit app's "Get Venue Studio". Only while phone cameras are on.
*/
export function ThisPhoneCameraEntry() {
  const { t } = useStudioCopy();
  const { onPrimary } = useThemeColors();
  const isOn = useVenueSmartFlags();
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  if (!isOn(VENUE_SMART_FLAGS.PHONE_CAMERAS)) return null;
  return (
    <DuncitButton
      testID="venue-smart-camera-count-here"
      label={t('venueSmartCameras.runtime.title')}
      icon={<MaterialIcons name="videocam" size={20} color={onPrimary} />}
      fullWidth
      onPress={() => navigation.navigate('VenueSmartPhoneCamera')}
    />
  );
}
