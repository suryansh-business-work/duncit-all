import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { createLogger, fireAndForget } from '@duncit/logs';
import { firstGraphQLError, parseApiError, type CampaignChannel } from '@duncit/utils';
import type { CampaignHistoryState } from './CampaignHistoryView';
import { useTranslation } from './i18n';
import type { CampaignHistorySource } from './source';
import type { PersonCampaignPage, PersonCampaignSummary } from './types';

const logger = createLogger('portal');

/** How many campaigns come at a time. */
export const CAMPAIGN_PAGE_SIZE = 20;

const queryOf = (page: number) => ({ page, page_size: CAMPAIGN_PAGE_SIZE });

/** What was shown, then the next page: newest first, so a campaign that slid onto it is not shown twice. */
function joined(shown: PersonCampaignPage, next: PersonCampaignPage): PersonCampaignPage {
  const known = new Set(shown.rows.map((row) => row.id));
  return { ...next, rows: [...shown.rows, ...next.rows.filter((row) => !known.has(row.id))] };
}

/** One person's campaigns from the server: the figures, and a page of campaigns at a time. */
export function useCampaignHistory(source: CampaignHistorySource, channel: CampaignChannel | null): CampaignHistoryState {
  const { t } = useTranslation();
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const summary = useQuery<{ summary: PersonCampaignSummary }>(source.summary, { variables: source.person, fetchPolicy: 'cache-and-network' });
  const { data, loading, error, fetchMore, refetch } = useQuery<{ campaigns: PersonCampaignPage }>(source.campaigns, {
    variables: { ...source.person, channels: channel ? [channel] : null, query: queryOf(1) },
    fetchPolicy: 'cache-and-network',
  });
  const page = data?.campaigns;

  const loadMore = async (after: PersonCampaignPage) => {
    setLoadingMore(true);
    setMoreError(null);
    try {
      await fetchMore({
        variables: { query: queryOf(after.page + 1) },
        updateQuery: (previous, { fetchMoreResult }) => ({ campaigns: joined(previous.campaigns, fetchMoreResult.campaigns) }),
      });
    } catch (failure) {
      setMoreError(parseApiError(failure, t('campaignHistory.moreFailed')));
    } finally {
      setLoadingMore(false);
    }
  };
  const retry = async () => {
    await Promise.all([refetch(), summary.refetch()]);
  };

  return {
    summary: summary.data?.summary ?? null,
    summaryFailed: Boolean(summary.error),
    rows: page?.rows ?? [],
    total: page?.total ?? 0,
    loading,
    refused: firstGraphQLError(error)?.extensions?.code === 'FORBIDDEN',
    error: error ? parseApiError(error, t('campaignHistory.loadFailed')) : null,
    hasMore: page ? page.page * page.page_size < page.total : false,
    loadingMore,
    moreError,
    onLoadMore: () => {
      if (page) fireAndForget(loadMore(page), logger, 'campaign-history', 'loadMore');
    },
    onRetry: () => fireAndForget(retry(), logger, 'campaign-history', 'retry'),
  };
}
