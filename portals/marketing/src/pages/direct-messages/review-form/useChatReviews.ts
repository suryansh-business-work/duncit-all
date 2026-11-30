import { useMutation, useQuery } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { periodInput, type PeriodValues } from '../period';
import { CREATE_SOCIAL_CHAT_SUMMARY, SOCIAL_CHAT_SUMMARIES, type SocialChatScopeInput, type SocialChatSummary } from '../queries';

/** The reviews kept before of the same chats shown beside a new one. */
const LISTED = 5;
const NONE: SocialChatSummary[] = [];

/** The AI reviews of these chats: the ones kept, and asking for another. */
export function useChatReviews(scope: SocialChatScopeInput) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ socialChatSummaries: SocialChatSummary[] }>(SOCIAL_CHAT_SUMMARIES, {
    variables: { ...scope, limit: LISTED },
    fetchPolicy: 'cache-and-network',
  });
  const [create, { loading: busy }] = useMutation<{ createSocialChatSummary: SocialChatSummary }>(CREATE_SOCIAL_CHAT_SUMMARY);

  const review = async (values: PeriodValues) => {
    try {
      await create({ variables: { input: { ...scope, ...periodInput(values) } } });
      await refetch();
      notify(t('marketing.chats.reviewReady'), 'success');
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return { summaries: data?.socialChatSummaries ?? NONE, loading: loading && !data, error, busy, review };
}
