import { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { BrandSocialRow } from '@/components/BrandSocialRow';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ListRow } from '@/components/mobile/ListRow';
import { ListSection } from '@/components/mobile/ListSection';
import { SearchBar } from '@/components/mobile/SearchBar';
import { MOBILE } from '@/constants/design';
import { useScrollTopOnTabEntry } from '@/hooks/useScrollTopOnTabEntry';
import { useTranslation } from '@/hooks/useTranslation';
import { CRM_NAV, moreSections } from '@/navigation/crmNav';
import { openNavTarget } from '@/navigation/navTarget';
import type { AppStackParamList } from '@/navigation/types';
import { appVersion } from '@/services/feedback';
import { useAuthStore } from '@/stores/auth.store';
import { MoreProfileCard } from './MoreProfileCard';
import { findPages, searchablePages } from './moreSearch';
import { MoreSearchResults } from './MoreSearchResults';
import { useAppPages } from './useAppPages';

const SECTIONS = moreSections(CRM_NAV);

/**
 * The More tab: a search over every page, who is signed in, then every CRM
 * portal sidebar page the tab bar does not hold, grouped as the portal groups
 * them, then the portal header's tools, the app's own settings and sign-out.
 * It replaces the old slide-in side menu, so every page is two taps away and
 * the thumb never reaches for the top corner.
 */
export function MoreScreen() {
  const { t } = useTranslation();
  const scrollRef = useScrollTopOnTabEntry<ScrollView>();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const signOut = useAuthStore((s) => s.signOut);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [search, setSearch] = useState('');
  const appPages = useAppPages();
  const found = useMemo(
    () => findPages(searchablePages(t, appPages), search),
    [t, appPages, search],
  );
  // The card at the top is the way to the profile, so it has no row of its own.
  const appRows = appPages.filter((page) => page.key !== 'profile');

  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 20, paddingBottom: 32 }}
      testID="more-list"
    >
      <SearchBar
        value={search}
        onChange={setSearch}
        placeholder={t('shell.chrome.searchMenu')}
        testID="more-search"
      />
      {search.trim() ? (
        <MoreSearchResults pages={found} />
      ) : (
        <>
          <MoreProfileCard onPress={() => navigation.navigate('Profile')} />
          {SECTIONS.map((section) => (
            <ListSection
              key={section.key}
              title={section.labelKey ? t(section.labelKey) : undefined}
              testID={`more-section-${section.key}`}
            >
              {section.items.map((item) => (
                <ListRow
                  key={item.key}
                  icon={item.icon}
                  title={t(item.labelKey)}
                  onPress={() => openNavTarget(navigation, item.target)}
                  testID={`nav-${item.key}`}
                />
              ))}
            </ListSection>
          ))}
          <ListSection title={t('crmApp.more.app')} testID="more-section-app">
            {appRows.map((page) => (
              <ListRow
                key={page.key}
                icon={page.icon}
                title={page.title}
                subtitle={page.subtitle}
                onPress={page.open}
                testID={`more-${page.key}`}
              />
            ))}
            <ListRow
              icon="logout"
              title={t('crmApp.settings.signOut')}
              destructive
              chevron={false}
              onPress={() => setConfirmSignOut(true)}
              testID="more-sign-out"
            />
          </ListSection>
          {/* The portal's profile menu ends on the same "Follow Duncit" row. */}
          <BrandSocialRow testID="more-brand-social" />
          <Text color="$muted" textAlign="center" fontSize="$2">
            {t('crmApp.settings.version', { vars: { version: appVersion() } })}
          </Text>
        </>
      )}
      <ConfirmDialog
        open={confirmSignOut}
        title={t('crmApp.settings.signOut')}
        message={t('crmApp.more.signOutConfirm')}
        confirmLabel={t('crmApp.settings.signOut')}
        cancelLabel={t('shell.common.cancel')}
        danger
        onConfirm={() => {
          setConfirmSignOut(false);
          fireAndForget(signOut(), logs.crmApp, 'crm-app/MoreScreen', 'signOut');
        }}
        onCancel={() => setConfirmSignOut(false)}
        testID="more-sign-out-confirm"
      />
    </ScrollView>
  );
}
