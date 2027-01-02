import { useMemo, useState } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { venueFeatureSections } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { GroupLabel } from '@/components/GroupLabel';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { DetailSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { FeatureSwitch } from '@/components/studio-options/FeatureSwitch';
import { useFeatureFlag, usePublicFeatureFlags } from '@/hooks/useFeatureFlag';
import { useHiddenVenueOptions } from '@/hooks/useHiddenVenueOptions';
import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Every page of the menu with its switch, under the menu's own groups. */
function Features() {
  const { t } = useTranslation();
  const roles = useMe().data?.me?.roles;
  const autoPods = useFeatureFlag('auto_pods');
  const appFlags = usePublicFeatureFlags();
  const { hidden, failed, retry, setShown, saving } = useHiddenVenueOptions();
  const [notSaved, setNotSaved] = useState(false);
  const sections = useMemo(
    () => venueFeatureSections(roles ?? [], { autoPods, appFlags }, hidden ?? []),
    [roles, autoPods, appFlags, hidden],
  );
  if (failed) {
    return (
      <EmptyState
        testID="venue-features-error"
        icon="cloud-off"
        title={t('studioMenu.features.loadFailed')}
        actionLabel={t('studioMenu.features.retry')}
        onAction={() => fireAndForget(retry())}
        actionTestID="venue-features-retry"
      />
    );
  }
  if (!hidden) return <DetailSkeleton testID="venue-features-loading" />;

  const change = async (key: string, shown: boolean) => {
    setNotSaved(false);
    setNotSaved(!(await setShown(key, shown)));
  };

  return (
    <>
      <Text fontSize={14} color="$muted">
        {t('studioMenu.features.intro')}
      </Text>
      {notSaved ? (
        <Text role="alert" testID="venue-features-not-saved" fontSize={14} color="$danger">
          {t('studioMenu.features.saveFailed')}
        </Text>
      ) : null}
      {sections.map((section) => (
        <YStack key={section.key} gap={8}>
          <GroupLabel title={t(`studioMenu.group.${section.key}`)} />
          <RowGroup testID={`venue-features-group-${section.key}`}>
            {section.rows.map((row) => (
              <YStack key={row.item.key} paddingHorizontal={16} paddingVertical={10}>
                <FeatureSwitch
                  row={row}
                  disabled={saving}
                  onChange={(shown) => fireAndForget(change(row.item.key, shown))}
                />
              </YStack>
            ))}
          </RowGroup>
        </YStack>
      ))}
    </>
  );
}

/**
 * Choose features: which pages the owner's Venue Studio menu shows, on every
 * app — in the member app and Venue Studio, from the Studio menu. mWeb twin:
 * pages/venue-features-page (rule 27).
 */
export function VenueFeaturesScreen() {
  const { t } = useTranslation();
  return (
    <StackScreen
      header
      title={t('mweb.studioOptions.venueFeatures')}
      testID="venue-features-screen"
    >
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <Features />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
