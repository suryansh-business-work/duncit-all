import { useState, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  HOST_POD_TABS,
  activeHostPodFilterCount,
  hostPodTab,
  type HostPodPage,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { StackScreen } from '@/components/StackScreen';
import { PillTabs } from '@/components/PillTabs';
import { GroupLabel } from '@/components/host-manage/GroupLabel';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { useHostPodSheets } from '@/components/host-manage/HostPodsSection/useHostPodSheets';
import type { HostPod } from '@/hooks/useHostPods';
import { useHostPodsTab, type HostPodsPageRow } from '@/hooks/useHostPodsTab';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { CreatePodButton } from './CreatePodButton';
import { HostPodFiltersSheet } from './HostPodFiltersSheet';
import { HostPodsSearchRow } from './HostPodsSearchRow';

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
  /** Requested and Draft Pods keep Create a Pod under the list, quietly. */
  createAtEnd?: boolean;
}

/**
 * One of the Host Studio's three pod screens (Your Pods, Requested Pods, Draft
 * Pods) — back + title, Create a Pod, its tabs with the server's counts, a
 * search, Type / Price filters, the rows and an empty state with one action.
 * The twin of mWeb's HostPodsTabPage.
 */
export function HostPodsTabScreen({
  page,
  title,
  testID,
  renderRow,
  before,
  createAtEnd = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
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

  const counted = tabs.map((item) => {
    const total = countOf(item.key);
    return {
      key: item.key,
      labelKey: item.labelKey,
      suffix: typeof total === 'number' ? `(${total})` : undefined,
    };
  });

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
      <EmptyState
        testID={`${testID}-error`}
        icon="error-outline"
        title={t('studioMenu.pods.loadFailed')}
        actionLabel={t('studioMenu.pods.retry')}
        actionTestID={`${testID}-retry`}
        onAction={() => fireAndForget(list.reload())}
      />
    );
  } else if (list.rows.length === 0) {
    body = (
      <EmptyState
        testID={`${testID}-empty`}
        icon="event"
        title={t(tab.emptyKey)}
        actionLabel={t('studioMenu.pods.createFirst')}
        actionIcon="add"
        actionTestID={`${testID}-create-first`}
        onAction={() => navigation.navigate('CreatePod')}
      />
    );
  } else {
    body = (
      <YStack gap={12}>
        {list.rows.map((pod, index) => (
          <RowGroup key={pod.id} place={index}>
            {renderRow(pod, { onOpen: openPod, onActions: openActions })}
          </RowGroup>
        ))}
      </YStack>
    );
  }
  const listed = !list.isLoading && !list.failed && list.rows.length > 0;
  // Empty offers to create one itself; with nothing to search or filter, neither is drawn.
  const empty = !list.isLoading && !list.failed && list.rows.length === 0;
  const bare = empty && !list.search && filterCount === 0;
  const createButton = <CreatePodButton testID={`${testID}-create`} quiet={createAtEnd} />;

  return (
    <StackScreen header title={title} testID={testID}>
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack gap={16} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          {createAtEnd || empty ? null : createButton}
          {before}
          {tabs.length > 1 ? (
            <PillTabs
              underline
              tabs={counted}
              value={tab.key}
              onChange={setTabKey}
              ariaLabel={title}
              testIDPrefix={`${testID}-tab`}
            />
          ) : (
            <GroupLabel text={t(tab.labelKey)} />
          )}
          {bare ? null : (
            <HostPodsSearchRow
              testID={testID}
              search={list.search}
              onSearch={list.setSearch}
              filterCount={filterCount}
              onFilters={() => setFiltersOpen(true)}
            />
          )}
          {notice ? (
            <Text fontSize={13} color="$success">
              {notice}
            </Text>
          ) : null}
          {listed ? body : <RowGroup rise>{body}</RowGroup>}
          {list.hasMore && !list.isLoading ? (
            <DuncitButton
              label={t('studioMenu.pods.showMore')}
              variant="outline"
              onPress={() => fireAndForget(list.showMore())}
              testID={`${testID}-more`}
              fullWidth
            />
          ) : null}
          {createAtEnd && !empty ? createButton : null}
          {bare ? null : (
            <Text fontSize={13} color="$muted" textAlign="center" testID={`${testID}-total`}>
              {t('studioMenu.pods.count', { vars: { count: list.total } })}
            </Text>
          )}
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
