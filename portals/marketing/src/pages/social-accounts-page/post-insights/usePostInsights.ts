import { useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { SOCIAL_POST_INSIGHTS, type PostKind, type SocialPostInsight } from './queries';

interface Answer {
  socialPostInsights: SocialPostInsight[];
}

/** What the networks say of a post, and asking them again. */
export function usePostInsights(kind: PostKind, id: string) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [refreshing, setRefreshing] = useState(false);
  const variables = { kind, id };
  const { data, loading, error } = useQuery<Answer>(SOCIAL_POST_INSIGHTS, { variables, fetchPolicy: 'cache-and-network' });

  const refresh = async () => {
    setRefreshing(true);
    try {
      const { data: read } = await client.query<Answer>({ query: SOCIAL_POST_INSIGHTS, variables: { ...variables, refresh: true }, fetchPolicy: 'network-only' });
      if (!read) return;
      client.writeQuery<Answer>({ query: SOCIAL_POST_INSIGHTS, variables, data: read });
      // A network that refused says so on its own card.
      if (read.socialPostInsights.every((insight) => insight.read_error === '')) notifySuccess(t('marketing.campaigns.social.read.done'));
    } catch (error_) {
      notifyError(parseApiError(error_, t('marketing.campaigns.social.read.failed')));
    } finally {
      setRefreshing(false);
    }
  };

  return { insights: data?.socialPostInsights, loading: loading && !data, error: data ? undefined : error, refresh, refreshing };
}
