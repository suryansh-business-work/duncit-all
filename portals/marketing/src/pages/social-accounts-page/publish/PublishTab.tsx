import { useCallback, useState } from 'react';
import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPlatform } from '../queries';
import type { SocialCalendarItem, SocialScheduledPost } from '../publish.queries';
import BulkBar from '../planner/bulk/BulkBar';
import PostProblems from '../planner/bulk/PostProblems';
import PlannerFilterBar from '../planner/filters/PlannerFilterBar';
import { usePlannerFilters } from '../planner/filters/usePlannerFilters';
import GoalProgress from '../planner/GoalProgress';
import { PlannerContext, type PlannerPost } from '../planner/planner';
import PlannerDialogs from '../planner/PlannerDialogs';
import QualityReport from '../planner/quality/QualityReport';
import { usePlannerState } from '../planner/usePlannerState';
import type { ComposerRequest } from './ComposerDialog';
import CalendarView from './CalendarView';
import QueueList from './QueueList';
import PlannedPostDrawer from './PlannedPostDrawer';
import PublishToolbar, { type PublishView } from './PublishToolbar';
import { suggestedTime } from './calendar-grid';

interface Props {
  onCompose: (request: ComposerRequest) => void;
  /** A post read back from a network was picked on the calendar. */
  onOpenPost: (postId: string) => void;
  /** Only posts to this network, on the calendar and in every list; absent or null for every network. */
  platform?: SocialPlatform | null;
}

/**
 * Buffer's publishing half: the calendar, the Queue / Awaiting approval /
 * Drafts / Sent lists and how good the posts are, with one Create post button
 * above them all. Posts are narrowed, ticked and changed several at a time in
 * every view. The calendar opens on today's month and a day's "+" starts a post
 * dated that day.
 */
export default function PublishTab({ onCompose, onOpenPost, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const [view, setView] = useState<PublishView>('CALENDAR');
  const [plannedId, setPlannedId] = useState<string | null>(null);
  const [shown, setShown] = useState<PlannerPost[]>([]);
  const state = usePlannerState(onCompose);
  const { planner, selection, progress } = state;
  const { filters, setFilters, clear } = usePlannerFilters();
  const editPost = useCallback((post: SocialScheduledPost) => onCompose({ post }), [onCompose]);

  const open = (item: SocialCalendarItem) => {
    if (item.kind === 'PUBLISHED') onOpenPost(item.id);
    else setPlannedId(item.id);
  };

  /** Ticks belong to the posts on screen: another view starts without them. */
  const changeView = (next: PublishView) => {
    selection.setSelecting(false);
    setView(next);
  };

  const body = () => {
    if (view === 'QUALITY') return <QualityReport planner={planner} checking={progress !== null} platform={platform} />;
    if (view !== 'CALENDAR') return <QueueList view={view} onEdit={editPost} platform={platform} filters={filters} onShown={setShown} />;
    return (
      <CalendarView
        onAdd={(day, today) => onCompose({ scheduled_at: suggestedTime(day, today) })}
        onOpen={open}
        platform={platform}
        filters={filters}
        onShown={setShown}
      />
    );
  };

  return (
    <PlannerContext.Provider value={planner}>
      <Stack spacing={2} data-testid="social-publish">
        <PublishToolbar view={view} onView={changeView} selecting={planner.picked !== null} onSelecting={selection.setSelecting} onCreate={() => onCompose({})} />
        {view !== 'QUALITY' && <PlannerFilterBar filters={filters} labels={state.labels} onChange={setFilters} onClear={clear} />}
        {view === 'CALENDAR' && <GoalProgress />}
        <PostProblems problems={state.problems} onClose={state.dismissProblems} />
        {progress && (
          <Box role="status" data-testid="planner-progress">
            <Typography variant="caption">{t('marketing.planner.checking', { vars: { done: progress.done, total: progress.total } })}</Typography>
            <LinearProgress variant="determinate" value={(progress.done / progress.total) * 100} aria-label={t('marketing.planner.checkQuality')} />
          </Box>
        )}
        {planner.picked && <BulkBar planner={planner} picked={planner.picked} shown={shown} onPickAll={selection.pickAll} onClear={selection.clear} />}
        {body()}
        <PlannedPostDrawer postId={plannedId} onEdit={editPost} onClose={() => setPlannedId(null)} />
        <PlannerDialogs state={state} />
      </Stack>
    </PlannerContext.Provider>
  );
}
