import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { StudioStackParamList } from '@studio/navigation/StudioStackParamList';

/*
  What `@/venueSmart/pos/useBackToPosHome` means inside the studio apps (metro,
  jest and tsconfig point that one specifier here): the counter is Venue
  Studio's POS tab, on an owner's phone and on a paired register alike.
*/
export function useBackToPosHome(): () => void {
  const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
  return () => navigation.navigate('Home', { screen: 'PosTab' });
}
