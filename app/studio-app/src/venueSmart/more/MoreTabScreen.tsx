import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { MoreTab } from '@/studio/screens/MoreTab';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';
import { useVenueDevice } from '@studio/venueSmart/device/deviceSession.store';

/** The shared More tab, in this app's frame, opening this app's Studio and Account tabs. */
export function MoreTabScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  const device = useVenueDevice() !== null;
  return (
    <StudioTabScreen testID="venue-smart-more-screen">
      <MoreTab device={device} onTab={(screen) => navigation.navigate('Home', { screen })} />
    </StudioTabScreen>
  );
}
