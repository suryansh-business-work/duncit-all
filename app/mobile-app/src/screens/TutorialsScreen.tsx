import { useMemo, useState, type ReactNode } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { YStack } from 'tamagui';
import {
  NO_TUTORIAL_FILTERS,
  hasTutorialFilters,
  parseTutorialFilters,
  TUTORIAL_FILTER_PARAMS,
  tutorialFilterParams,
  tutorialSheetFilterCount,
  SUPPORT_FLAGS,
  type TutorialFilters,
} from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { ReportContentSheet } from '@/components/content-report/ReportContentSheet';
import { DetailSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { withSupportFlag } from '@/components/support/withSupportFlag';
import { TutorialCommentsSheet } from '@/components/tutorials/TutorialCommentsSheet';
import { TutorialFeed } from '@/components/tutorials/TutorialFeed';
import { TutorialFilterSheet } from '@/components/tutorials/TutorialFilterSheet';
import { TutorialHeaderActions } from '@/components/tutorials/TutorialHeaderActions';
import { TutorialInsightsSheet } from '@/components/tutorials/TutorialInsightsSheet';
import { TutorialMenuSheet } from '@/components/tutorials/TutorialMenuSheet';
import { TutorialNoticeBar } from '@/components/tutorials/TutorialNoticeBar';
import { TutorialToolbar } from '@/components/tutorials/TutorialToolbar';
import { useTranslation } from '@/hooks/useTranslation';
import { useTutorialActions } from '@/hooks/useTutorialActions';
import { useTutorialFeed, useTutorialTopics, type TutorialItem } from '@/hooks/useTutorialFeed';
import { useTutorialMenu } from '@/hooks/useTutorialMenu';
import { useTutorialOptions } from '@/hooks/useTutorialOptions';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

type TutorialsRoute = RouteProp<RootStackParamList, 'Tutorials'>;

/** Every filter param, cleared ones as undefined — setParams merges, so a
 * cleared filter must be named to leave the route. */
function routeParamsFor(filters: TutorialFilters): NonNullable<RootStackParamList['Tutorials']> {
  const set = tutorialFilterParams(filters);
  return {
    q: set[TUTORIAL_FILTER_PARAMS.search],
    topic: set[TUTORIAL_FILTER_PARAMS.topic],
    lang: set[TUTORIAL_FILTER_PARAMS.language],
    show: set[TUTORIAL_FILTER_PARAMS.show],
    v: set[TUTORIAL_FILTER_PARAMS.focus],
  };
}

/** Learnings — short how-to videos with search, topics and filters; like, comment,
 * share, save, rate and a Watched check. mWeb twin: /learnings. */
function TutorialsContent() {
  const { t } = useTranslation();
  const route = useRoute<TutorialsRoute>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Tutorials'>>();
  const params = route.params;
  const filters = useMemo(
    () => parseTutorialFilters((name) => (params as Record<string, unknown> | undefined)?.[name]),
    [params],
  );
  const topics = useTutorialTopics();
  const options = useTutorialOptions();
  const feed = useTutorialFeed(filters);
  const actions = useTutorialActions(feed.patch);
  const menu = useTutorialMenu(feed.patch, actions.setNotice);
  const [commentsFor, setCommentsFor] = useState<TutorialItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(filters.search !== '');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const changeFilters = (next: Partial<TutorialFilters>) =>
    navigation.setParams(routeParamsFor({ ...filters, ...next, focus: '' }));
  const clearFilters = () => navigation.setParams(routeParamsFor(NO_TUTORIAL_FILTERS));
  const toggleSearch = () => {
    if (searchOpen && filters.search) changeFilters({ search: '' });
    setSearchOpen((open) => !open);
  };

  let body: ReactNode;
  if (feed.loading) {
    body = <DetailSkeleton testID="tutorials-loading" />;
  } else if (feed.failed) {
    body = (
      <EmptyState
        icon="error-outline"
        title={t('mweb.tutorials.loadFailed')}
        actionLabel={t('mweb.tutorials.retry')}
        onAction={feed.retry}
        testID="tutorials-error"
        actionTestID="tutorials-retry"
      />
    );
  } else if (feed.rows.length === 0) {
    const narrowed = hasTutorialFilters(filters);
    body = (
      <YStack flex={1} justifyContent="center">
        <EmptyState
          icon="ondemand-video"
          title={t('mweb.tutorials.empty')}
          hint={narrowed ? t('mweb.tutorials.emptyHint') : t('mweb.tutorials.subtitle')}
          actionLabel={narrowed ? t('mweb.tutorials.clearFilters') : undefined}
          onAction={narrowed ? clearFilters : undefined}
          testID="tutorials-empty"
          actionTestID="tutorials-clear-filters"
        />
      </YStack>
    );
  } else {
    body = (
      <TutorialFeed
        rows={feed.rows}
        topics={topics}
        options={options}
        focusId={filters.focus}
        language={filters.language}
        loadingMore={feed.loadingMore}
        onEndReached={feed.loadMore}
        onLike={(item) => fireAndForget(actions.toggleLike(item))}
        onComment={setCommentsFor}
        onShare={(item) => fireAndForget(actions.share(item))}
        onMore={menu.openMenu}
        onStarted={actions.markStarted}
        onWatched={actions.markWatched}
      />
    );
  }

  return (
    <StackScreen
      title={t('mweb.tutorials.title')}
      testID="tutorials-screen"
      right={
        <TutorialHeaderActions
          searchOpen={searchOpen}
          filterCount={tutorialSheetFilterCount(filters)}
          onToggleSearch={toggleSearch}
          onOpenFilters={() => setFiltersOpen(true)}
        />
      }
    >
      <TutorialToolbar
        filters={filters}
        topics={topics}
        searchOpen={searchOpen}
        onChange={changeFilters}
      />
      {actions.notice ? (
        <TutorialNoticeBar notice={actions.notice} onDismiss={actions.clearNotice} />
      ) : null}
      <YStack flex={1}>{body}</YStack>
      <TutorialFilterSheet
        open={filtersOpen}
        filters={filters}
        onChange={changeFilters}
        onClose={() => setFiltersOpen(false)}
      />
      <TutorialMenuSheet
        item={menu.menuFor}
        options={options}
        onClose={menu.closeMenu}
        onAction={(action, item) => fireAndForget(menu.run(action, item))}
      />
      <TutorialInsightsSheet item={menu.insightsFor} onClose={menu.closeInsights} />
      <ReportContentSheet targetId={menu.reportFor} kind="TUTORIAL" onClose={menu.closeReport} />
      {commentsFor ? (
        <TutorialCommentsSheet
          tutorialId={commentsFor.id}
          onClose={() => setCommentsFor(null)}
          onCountChange={(delta) => feed.bumpComments(commentsFor.id, delta)}
        />
      ) : null}
    </StackScreen>
  );
}

export const TutorialsScreen = withSupportFlag(TutorialsContent, SUPPORT_FLAGS.TUTORIALS, {
  title: (t) => t('mweb.tutorials.title'),
  testID: 'tutorials-screen',
});
