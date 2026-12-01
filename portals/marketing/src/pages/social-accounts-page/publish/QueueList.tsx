import { useEffect, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack } from '@mui/material';
import { EmptyState } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPlatform } from '../queries';
import { SOCIAL_SCHEDULED_POSTS, platformVariables, type SocialQueueView, type SocialScheduledPost } from '../publish.queries';
import { passes, type PlannerFilters } from '../planner/filters/filters';
import { plannerPostOf, usePlanner, type PlannerPost } from '../planner/planner';
import ScheduledPostCard from './ScheduledPostCard';

/** A post going out right now is followed until it lands — every few seconds, and only while one is. */
const FOLLOW_MS = 5_000;

const EMPTY: Record<SocialQueueView, string> = {
  QUEUE: 'marketing.social.emptyQueue',
  APPROVALS: 'marketing.social.emptyApprovals',
  DRAFTS: 'marketing.social.emptyDrafts',
  SENT: 'marketing.social.emptySent',
};

interface Props {
  view: SocialQueueView;
  onEdit: (post: SocialScheduledPost) => void;
  /** Only posts going to this network; absent or null for every network. */
  platform?: SocialPlatform | null;
  /** What else narrows the list; absent, everything shows. */
  filters?: PlannerFilters;
  /** Told the posts on screen each time they change. */
  onShown?: (posts: PlannerPost[]) => void;
}

const NO_POSTS: SocialScheduledPost[] = [];

/** Buffer's Queue, Awaiting approval, Drafts and Sent: the posts written here, soonest (or newest) first. */
export default function QueueList({ view, onEdit, platform, filters, onShown }: Readonly<Props>) {
  const { t } = useTranslation();
  const minScore = usePlanner()?.minScore ?? 0;
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ socialScheduledPosts: SocialScheduledPost[] }>(
    SOCIAL_SCHEDULED_POSTS,
    { variables: { view, ...platformVariables(platform) }, fetchPolicy: 'cache-and-network' }
  );
  const all = data?.socialScheduledPosts ?? NO_POSTS;
  const posts = useMemo(() => (filters ? all.filter((post) => passes(plannerPostOf(post), filters, minScore)) : all), [all, filters, minScore]);
  const publishing = all.some((post) => post.status === 'PUBLISHING');
  useEffect(() => onShown?.(posts.map(plannerPostOf)), [onShown, posts]);

  useEffect(() => {
    if (!publishing) return undefined;
    startPolling(FOLLOW_MS);
    return () => stopPolling();
  }, [publishing, startPolling, stopPolling]);

  if (loading && !data) return <LinearProgress />;
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (posts.length === 0 && all.length > 0) {
    return <EmptyState compact title={t('marketing.planner.nothingMatches')} data-testid="social-queue-nothing-matches" />;
  }
  if (posts.length === 0) {
    return (
      <EmptyState
        compact
        title={t(EMPTY[view])}
        body={view === 'APPROVALS' ? t('marketing.social.emptyApprovalsBody') : undefined}
        data-testid={`social-queue-empty-${view.toLowerCase()}`}
      />
    );
  }
  return (
    <Stack spacing={1.5} data-testid={`social-queue-${view.toLowerCase()}`}>
      {posts.map((post) => (
        <ScheduledPostCard key={post.id} post={post} onEdit={onEdit} />
      ))}
    </Stack>
  );
}
