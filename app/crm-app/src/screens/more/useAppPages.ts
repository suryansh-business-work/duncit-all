import { useMemo } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import type { IconName } from '@/components/mobile/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';

/** A page of the app that is not in the portal's sidebar. */
export interface AppPage {
  key: string;
  title: string;
  subtitle: string;
  icon: IconName;
  open: () => void;
}

/**
 * The pages that are not in the portal's sidebar: the profile first (the card
 * at the top of More opens it), then the rows of More › App — the portal
 * header's tools, and the app's own settings last.
 */
export function useAppPages(): AppPage[] {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  return useMemo(
    () => [
      {
        key: 'profile',
        title: t('shell.profile.title'),
        subtitle: t('shell.profile.details.aboutHint'),
        icon: 'person',
        open: () => navigation.navigate('Profile'),
      },
      {
        key: 'agent',
        title: t('shell.agent.title'),
        subtitle: t('shell.agent.subtitle'),
        icon: 'smart-toy',
        open: () => navigation.navigate('Agent'),
      },
      {
        key: 'ask-bot',
        title: t('shell.askBot.title'),
        subtitle: t('shell.appsDrawer.askBot.description'),
        icon: 'hub',
        open: () => navigation.navigate('AskBots'),
      },
      {
        key: 'ai-usage',
        title: t('aiLimits.menu.label'),
        subtitle: t('aiLimits.menu.subtitle'),
        icon: 'auto-awesome',
        open: () => navigation.navigate('AiUsage'),
      },
      {
        key: 'background-jobs',
        title: t('shell.jobs.title'),
        subtitle: t('crmApp.jobs.menuHint'),
        icon: 'playlist-add-check',
        open: () => navigation.navigate('BackgroundJobs'),
      },
      {
        key: 'settings',
        title: t('crmApp.tabs.settings'),
        subtitle: t('crmApp.more.settingsHint'),
        icon: 'settings',
        open: () => navigation.navigate('Settings'),
      },
    ],
    [t, navigation],
  );
}
