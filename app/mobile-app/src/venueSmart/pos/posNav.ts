import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from '@/navigation/types';

/** The studio stack, as every POS screen moves around it. */
export const usePosNav = () => useNavigation<NativeStackNavigationProp<RootStackParamList>>();
