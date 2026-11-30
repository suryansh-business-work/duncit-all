import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';

interface Props<A, C> {
  campaignId: string;
  /** Reads one campaign of the channel by `$id`, as `campaignDetail`. */
  query: DocumentNode;
  /** The channel's own part of what is read. */
  contentOf: (app: A) => C | null;
  children: (content: C, app: A) => ReactNode;
}

/** What an app campaign says, once it is read. */
export default function ContentPanel<A, C>({ campaignId, query, contentOf, children }: Readonly<Props<A, C>>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ campaignDetail: { app: A | null } }>(query, { variables: { id: campaignId }, fetchPolicy: 'no-cache' });
  const app = data?.campaignDetail.app;
  const content = app && contentOf(app);
  return (
    <QueryGuard
      loading={loading}
      error={error}
      errorText={error && parseApiError(error, t('marketing.campaigns.loadFailed'))}
      notFound={!content}
      notFoundText={t('marketing.campaigns.app.notWritten')}
    >
      {() => app && content && children(content, app)}
    </QueryGuard>
  );
}
