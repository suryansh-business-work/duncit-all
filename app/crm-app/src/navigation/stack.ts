import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { AppStackParamList } from './types';

/** The app's one stack: the navigator and the files that hold groups of its screens share it. */
export const Stack = createNativeStackNavigator<AppStackParamList>();
