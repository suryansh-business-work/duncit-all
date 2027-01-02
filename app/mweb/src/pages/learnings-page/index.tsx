import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack } from '@mui/material';
import OndemandVideoIcon from '@mui/icons-material/OndemandVideo';
import { DuncitButton } from '@duncit/buttons';
import { hasTutorialFilters, parseTutorialFilters, SUPPORT_FLAGS, tutorialFilterParams, type TutorialFilters } from '@duncit/utils';
import ReportContentDialog from '../../components/content-report/ReportContentDialog';
import EmptyState from '../../components/EmptyState';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import { useTranslation } from '../../i18n/useTranslation';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import SupportShell from '../support-hub/SupportShell';
import SupportFeatureOff from '../support-hub/SupportFeatureOff';
import LearningCommentsDrawer from './LearningCommentsDrawer';
import LearningInsightsDialog from './LearningInsightsDialog';
import LearningReels from './LearningReels';
import LearningsToolbar from './LearningsToolbar';
import { useLearningActions } from './useLearningActions';
import { useLearningFeed } from './useLearningFeed';
import { useLearningMenu } from './useLearningMenu';
import { useLearningOptions } from './useLearningOptions';
import { LEARNING_TOPICS, type LearningCard, type LearningTopicsData } from './queries';
import { AIRY } from '../../components/ui-standard/layout';

/** What the toolbar leaves, with the state centred in it — as on native. */
const STATE_SX = { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' } as const;

/** The reel fills the same space, edge to edge: it steps out of the shell's 16px gutter. */
const REEL_SX = { flex: 1, minHeight: 0, mx: -AIRY.gutter, position: 'relative', overflow: 'hidden' } as const;

/** What decides the list: a change of any of these is a new feed, read from its top. */
const feedKey = (filters: TutorialFilters) =>
  [filters.search, filters.topic, filters.language, filters.show, filters.focus].join('|');

/**
 * Learnings (code name: tutorials) — short how-to videos from the Support
 * portal, as a vertical reel. The filters live in the URL so a link reproduces
 * the view. Native twin: TutorialsScreen. While Tutorials is switched off the
 * reel is unmounted and a switched-off notice shows in its place.
 */
export default function LearningsPage() {
  const { t } = useTranslation();
  const tutorialsOn = useFeatureFlag(SUPPORT_FLAGS.TUTORIALS, true);
  if (tutorialsOn) return <LearningsReel />;
  return (
    <SupportShell title={t('mweb.sidebar.tutorials')}>
      <SupportFeatureOff />
    </SupportShell>
  );
}

function LearningsReel() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseTutorialFilters((name) => params.get(name)), [params]);
  const setFilters = useCallback(
    (change: Partial<TutorialFilters>) => setParams(tutorialFilterParams({ ...filters, ...change }), { replace: true }),
    [filters, setParams],
  );
  const topicsQuery = useQuery<LearningTopicsData>(LEARNING_TOPICS);
  const topics = useMemo(() => topicsQuery.data?.tutorialTopics ?? [], [topicsQuery.data]);
  const topicLabels = useMemo(() => new Map(topics.map((topic) => [topic.key, topic.label])), [topics]);

  const options = useLearningOptions();
  const feed = useLearningFeed(filters);
  const actions = useLearningActions(feed.patch);
  const menu = useLearningMenu(feed.patch);
  const [commentsFor, setCommentsFor] = useState<LearningCard | null>(null);
  const onCountChange = useCallback(
    (card: LearningCard, delta: number) => {
      const current = feed.rows.find((row) => row.id === card.id)?.comment_count ?? card.comment_count;
      feed.patch(card.id, { comment_count: Math.max(0, current + delta) });
    },
    [feed],
  );

  const renderBody = () => {
    if (feed.loading) {
      return (
        <Stack sx={STATE_SX} data-testid="learnings-loading">
          <CircularProgress aria-label={t('mweb.a11y.loading')} />
        </Stack>
      );
    }
    if (feed.error) {
      return (
        <Alert
          severity="error"
          data-testid="learnings-error"
          action={<DuncitButton size="small" onClick={() => { feed.refetch().catch(() => undefined); }}>{t('mweb.tutorials.retry')}</DuncitButton>}
        >
          {t('mweb.tutorials.loadFailed')}
        </Alert>
      );
    }
    if (feed.rows.length === 0) {
      const narrowed = hasTutorialFilters(filters);
      return (
        <Stack sx={STATE_SX} data-testid="learnings-empty">
          <EmptyState
            icon={<OndemandVideoIcon />}
            title={t('mweb.tutorials.empty')}
            hint={narrowed ? t('mweb.tutorials.emptyHint') : t('mweb.tutorials.subtitle')}
            actionLabel={narrowed ? t('mweb.tutorials.clearFilters') : undefined}
            onAction={narrowed ? () => setParams({}, { replace: true }) : undefined}
          />
        </Stack>
      );
    }
    return (
      <Box sx={REEL_SX}>
        <LearningReels
          key={feedKey(feed.filters)}
          cards={feed.rows}
          topicLabels={topicLabels}
          options={options}
          language={feed.filters.language}
          onNearEnd={() => { feed.loadMore().catch(() => undefined); }}
          onLike={(card) => { actions.like(card).catch(() => undefined); }}
          onComments={setCommentsFor}
          onShare={(card) => { actions.share(card).catch(() => undefined); }}
          onStarted={actions.started}
          onWatched={actions.watched}
          onMenuAction={(action, card) => { menu.run(action, card).catch(() => undefined); }}
        />
        {feed.loadingMore && (
          <CircularProgress size={20} aria-label={t('mweb.tutorials.loadingMore')} sx={{ position: 'absolute', top: 12, left: '50%', ml: '-10px', color: 'common.white' }} />
        )}
      </Box>
    );
  };

  return (
    <Stack data-testid="learnings-page" useFlexGap spacing={1.5} sx={{ height: '100%', minHeight: 0, ...RISE_CHILDREN_SX }}>
      <LearningsToolbar filters={filters} topics={topics} onChange={setFilters} />
      {renderBody()}
      <LearningCommentsDrawer card={commentsFor} onClose={() => setCommentsFor(null)} onCountChange={onCountChange} />
      <LearningInsightsDialog card={menu.insightsFor} onClose={menu.closeInsights} />
      <ReportContentDialog targetId={menu.reportFor} kind="TUTORIAL" onClose={menu.closeReport} />
    </Stack>
  );
}
