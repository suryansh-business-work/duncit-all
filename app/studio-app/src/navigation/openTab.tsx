import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { currentStudio } from '@studio/variant/currentStudio';

import { tabsFor, type StudioTabParamList } from '@/studio/tabs/tabs';
import type { StudioStackParamList } from './StudioStackParamList';

/**
 * A member-app route that a studio app answers with one of its own tabs: the
 * route steps straight into that tab. A studio's Options screen (where a
 * member screen, an option whose flag is off, a deep link or the header's
 * Studio search sends the partner) opens the Studio tab; "Menu" (the header's
 * avatar) opens Account. An app without the tab (Gig Jobs has no Studio tab)
 * opens its Dashboard instead.
 */
export function openTab(tab: keyof StudioTabParamList) {
  function OpenTab() {
    const navigation = useNavigation<NativeStackNavigationProp<StudioStackParamList>>();
    useEffect(() => {
      const shown = tabsFor(currentStudio()).tabs.some((candidate) => candidate.name === tab);
      navigation.replace('Home', { screen: shown ? tab : 'HomeTab' });
    }, [navigation]);
    return null;
  }
  OpenTab.displayName = `OpenTab(${tab})`;
  return OpenTab;
}

export const OpenStudioTab = openTab('StudioTab');
export const OpenAccountTab = openTab('AccountTab');
