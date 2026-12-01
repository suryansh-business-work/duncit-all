import { useId, type ReactNode } from 'react';
import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { freeAt } from '../../campaigns/social/overview/figures';
import { useIsAhead } from '../../campaigns/social/overview/useIsAhead';
import NetworkInsightsCard from './NetworkInsightsCard';
import type { PostKind, SocialPostInsight } from './queries';
import { usePostInsights } from './usePostInsights';

interface Props {
  kind: PostKind;
  id: string;
  /** What goes under a network's figures. */
  under?: (insight: SocialPostInsight) => ReactNode;
}

const NONE: readonly SocialPostInsight[] = [];

/** From when one of the networks may be asked again: a minute after it last gave figures, or at once. */
const anyFreeAt = (insights: readonly SocialPostInsight[]): number =>
  Math.min(...insights.map(({ read_at, figures }) => freeAt({ read_at, next_read_at: null, figures })));

/** How a post that is out did: every network's own figures, read when it is opened and whenever somebody asks. */
export default function PostInsights({ kind, id, under }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const whyId = useId();
  const { insights = NONE, loading, error, refresh, refreshing } = usePostInsights(kind, id);
  const held = useIsAhead(insights.length > 0 ? anyFreeAt(insights) : 0);

  return (
    <Stack component="section" spacing={2} aria-labelledby={titleId} data-testid="post-insights">
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography id={titleId} variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
          {t('marketing.postInsights.heading')}
        </Typography>
        {insights.length > 0 && (
          <DuncitButton
            size="small"
            startIcon={<SyncIcon />}
            loading={refreshing}
            disabled={held}
            aria-describedby={held ? whyId : undefined}
            onClick={refresh}
            data-testid="post-insights-refresh"
          >
            {t('marketing.campaigns.social.read.refresh')}
          </DuncitButton>
        )}
      </Stack>
      {held && (
        <Typography id={whyId} variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.campaigns.social.read.fresh')}
        </Typography>
      )}
      {loading && <LinearProgress aria-label={t('marketing.postInsights.loading')} />}
      {error && <Alert severity="error">{parseApiError(error, t('marketing.campaigns.social.read.failed'))}</Alert>}
      {insights.map((insight) => (
        <Stack key={insight.account_id} spacing={2}>
          <NetworkInsightsCard insight={insight} />
          {under?.(insight)}
        </Stack>
      ))}
    </Stack>
  );
}
