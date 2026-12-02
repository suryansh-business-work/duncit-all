import { useState, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Spinner, Text, XStack, YStack } from 'tamagui';
import {
  HOST_POD_TABS,
  activeHostPodFilterCount,
  hostPodTab,
  type HostPodPage,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { FilterChip } from '@/components/leaderboard/LeaderboardFilters';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { useHostPodSheets } from '@/components/host-manage/HostPodsSection/useHostPodSheets';
import type { HostPod } from '@/hooks/useHostPods';
import { useHostPodsTab, type HostPodsPageRow } from '@/hooks/useHostPodsTab';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { HostPodFiltersSheet } from './HostPodFiltersSheet';

/** The counts query's fields — one per tab key (HOST_POD_TABS). */
const COUNT_FIELDS = ['upcoming', 'live', 'past', 'waiting', 'rejected', 'saved'] as const;

export interface PodRowHandlers {
  onOpen: (pod: HostPod) => void;
  onActions: (pod: HostPod) => void;
}

interface Props {
  page: HostPodPage;
  title: string;
  testID: string;
  renderRow: (pod: HostPodsPageRow, handlers: PodRowHandlers) => ReactNode;
  /** Above the tabs: the commission banner, the autosaved drafts. */
  before?: ReactNode;
}

/**
 * One of the Host Studio's three pod screens (Your Pods, Requested Pods, Draft
 * Pods) — back + title, Create a Pod, its tabs with the server's counts, a
 * search, Type / Price filters, the rows and an empty state with one action.
 * The twin of mWeb's HostPodsTabPage.
 */
export function HostPodsTabScreen({ page, title, testID, renderRow, before }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const tabs = HOST_POD_TABS[page];
  const [tabKey, setTabKey] = useState(tabs[0].key);
  const tab = hostPodTab(page, tabKey);
  const list = useHostPodsTab(tab);
  const { openActions, openPod, notice, sheets } = useHostPodSheets({ refetch: list.reload });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = activeHostPodFilterCount(list.filters);
  const countOf = (key: string) => {
    const field = COUNT_FIELDS.find((name) => name === key);
    return field ? list.counts?.[field]?.total : undefined;
  };

  let body: ReactNode;
  if (list.isLoading) {
    body = (
      <YStack paddingVertical={24} alignItems="center">
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          color="$primary"
          testID={`${testID}-loading`}
        />
      </YStack>
    );
  } else if (list.failed) {
    body = (
      <YStack gap={12} padding={16} alignItems="center" testID={`${testID}-error`}>
        <Text fontSize={15} color="$danger" textAlign="center">
          {t('studioMenu.pods.loadFailed')}
        </Text>
        <DuncitButton
          label={t('studioMenu.pods.retry')}
          variant="outline"
          onPress={() => fireAndForget(list.reload())}
        />
      </YStack>
    );
  } else if (list.rows.length === 0) {
    body = (
      <YStack gap={12} padding={16} alignItems="center" testID={`${testID}-empty`}>
        <Text fontSize={15} color="$muted" textAlign="center">
          {t(tab.emptyKey)}
        </Text>
        <DuncitButton
          label={t('studioMenu.pods.createFirst')}
          variant="outline"
          onPress={() => navigation.navigate('CreatePod')}
        />
      </YStack>
    );
  } else {
    body = list.rows.map((pod) => renderRow(pod, { onOpen: openPod, onActions: openActions }));
  }

  return (
    <StackScreen header title={title} testID={testID}>
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={16} padding={16} paddingBottom={48}>
          <DuncitButton
            label={t('mweb.hostManage.createAPod')}
            onPress={() => navigation.navigate('CreatePod')}
            testID={`${testID}-create`}
            fullWidth
          />
          {before}
          {tabs.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
              role="tablist"
            >
              {tabs.map((item) => {
                const total = countOf(item.key);
                const label = t(item.labelKey);
                return (
                  <FilterChip
                    key={item.key}
                    testID={`${testID}-tab-${item.key}`}
                    label={typeof total === 'number' ? `${label} (${total})` : label}
                    selected={item.key === tab.key}
                    onPress={() => setTabKey(item.key)}
                  />
                );
              })}
            </ScrollView>
          ) : null}
          <XStack
            alignItems="center"
            gap={8}
            borderWidth={1}
            borderColor="$inputBorder"
            borderRadius={12}
            paddingHorizontal={12}
          >
            <MaterialIcons name="search" size={18} color={muted} />
            <Input
              testID={`${testID}-search`}
              flex={1}
              borderWidth={0}
              backgroundColor="transparent"
              value={list.search}
              onChangeText={list.setSearch}
              placeholder={t('studioMenu.pods.searchLabel')}
              aria-label={t('studioMenu.pods.searchLabel')}
              autoCapitalize="none"
              returnKeyType="search"
            />
          </XStack>
          <XStack alignItems="center" justifyContent="space-between">
            <Text fontSize={13} color="$muted" testID={`${testID}-total`}>
              {t('studioMenu.pods.count', { vars: { count: list.total } })}
            </Text>
            <FilterChip
              testID={`${testID}-filters`}
              label={
                filterCount
                  ? t('studioMenu.pods.filterCount', { vars: { count: filterCount } })
                  : t('studioMenu.pods.filter')
              }
              selected={filterCount > 0}
              onPress={() => setFiltersOpen(true)}
            />
          </XStack>
          {notice ? (
            <Text fontSize={13} color="$success">
              {notice}
            </Text>
          ) : null}
          <RowGroup>{body}</RowGroup>
          {list.hasMore && !list.isLoading ? (
            <DuncitButton
              label={t('studioMenu.pods.showMore')}
              variant="outline"
              onPress={() => fireAndForget(list.showMore())}
              testID={`${testID}-more`}
              fullWidth
            />
          ) : null}
        </YStack>
      </RefreshScrollView>
      <HostPodFiltersSheet
        open={filtersOpen}
        initial={list.filters}
        onApply={(next) => {
          list.setFilters(next);
          setFiltersOpen(false);
        }}
        onClose={() => setFiltersOpen(false)}
      />
      {sheets}
    </StackScreen>
  );
}
