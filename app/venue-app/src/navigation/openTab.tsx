import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { VenueTabParamList } from './tabs';
import type { VenueStackParamList } from './VenueStackParamList';

/**
 * A member-app route that Venue Studio answers with one of its own tabs: the
 * route steps straight into that tab. "Venue Options" (where a member screen,
 * an option whose flag is off, a deep link or the header's Studio search sends
 * the owner) opens the Studio tab; "Menu" (the header's avatar) opens Account.
 */
export function openTab(tab: keyof VenueTabParamList) {
  function OpenTab() {
    const navigation = useNavigation<NativeStackNavigationProp<VenueStackParamList>>();
    useEffect(() => {
      navigation.replace('Home', { screen: tab });
    }, [navigation]);
    return null;
  }
  OpenTab.displayName = `OpenTab(${tab})`;
  return OpenTab;
}

export const OpenStudioTab = openTab('StudioTab');
export const OpenAccountTab = openTab('AccountTab');
