import { useState } from 'react';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';

import { FormLayout } from '@/components/mobile/FormLayout';
import { ListRow } from '@/components/mobile/ListRow';
import { ListSection } from '@/components/mobile/ListSection';
import { TabBar, type TabItem } from '@/components/TabBar';
import { PROFILE_TABS, type ProfileTab } from '@/features/profile/profile.types';
import { useMyProfile } from '@/features/profile/useMyProfile';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { AppStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/auth.store';
import { DetailsTab } from './DetailsTab';
import { LoginActivityTab } from './LoginActivityTab';
import { NotificationsTab } from './NotificationsTab';
import { ProfileIdentity } from './ProfileIdentity';
import { SecurityTab } from './SecurityTab';

const profileTabs = (t: Translate): TabItem[] => {
  const labels: Record<ProfileTab, string> = {
    profile: t('shell.profile.tabs.profile'),
    security: t('shell.profile.tabs.security'),
    activity: t('shell.profile.tabs.activity'),
    notifications: t('shell.profile.tabs.notifications'),
    'ai-usage': t('aiLimits.menu.label'),
  };
  return PROFILE_TABS.map((key) => ({ key, label: labels[key] }));
};

/** The person's own AI limit has its own screen; this is the way to it. */
function AiUsageLink() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  return (
    <ListSection>
      <ListRow
        icon="auto-awesome"
        title={t('aiLimits.menu.label')}
        subtitle={t('aiLimits.menu.subtitle')}
        onPress={() => navigation.navigate('AiUsage')}
        testID="profile-ai-usage"
      />
    </ListSection>
  );
}

/**
 * The portal's Profile page on a phone: who is signed in, then Profile (photo,
 * name, bio, links, privacy, language, roles), Security (password, two-factor,
 * sign out everywhere), Login activity, Notifications and AI usage. Every
 * switch and form writes through the same server rules the portal uses.
 */
export function ProfileScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'Profile'>>();
  const [tab, setTab] = useState<string>(params?.tab ?? 'profile');
  const user = useAuthStore((s) => s.user);
  const mine = useMyProfile(t);
  // Until the details arrive (or when they cannot be read) the session says who this is.
  const who = mine.profile ?? user;
  const name =
    [who?.first_name, who?.last_name].filter(Boolean).join(' ') || t('shell.profile.fallbackName');

  return (
    <FormLayout testID="profile-screen">
      <ProfileIdentity name={name} email={who?.email} photo={mine.profile?.profile_photo} />
      <TabBar tabs={profileTabs(t)} active={tab} onChange={setTab} testID="profile-tab" />
      {tab === 'profile' ? <DetailsTab mine={mine} name={name} /> : null}
      {tab === 'security' ? <SecurityTab /> : null}
      {tab === 'activity' ? <LoginActivityTab /> : null}
      {tab === 'notifications' ? <NotificationsTab /> : null}
      {tab === 'ai-usage' ? <AiUsageLink /> : null}
    </FormLayout>
  );
}
