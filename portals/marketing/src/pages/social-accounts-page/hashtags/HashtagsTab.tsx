import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { PageIntro } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { AUTO_ACCOUNT, HashtagSearchForm, hashtagOf, type HashtagSearchValues } from '../hashtag-search-form';
import type { SocialAccount } from '../queries';
import { hashtagColumns } from './hashtagColumns';
import { SOCIAL_HASHTAG_SEARCH, type SocialHashtagPost, type SocialHashtagSearch } from './hashtags.queries';

const getRowId = (row: SocialHashtagPost) => row.id;

/**
 * Social Accounts › Hashtags: public Instagram posts that carry a hashtag —
 * its top posts or those of the last 24 hours — read through one of our
 * accounts connected through Facebook. Meta allows 30 different hashtags per
 * account in 7 days; the result says how many are used.
 */
export default function HashtagsTab({ accounts }: Readonly<{ accounts: readonly SocialAccount[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [search, setSearch] = useState<HashtagSearchValues | null>(null);
  const { data, loading, error } = useQuery<{ socialHashtagSearch: SocialHashtagSearch }>(SOCIAL_HASHTAG_SEARCH, {
    skip: !search,
    variables: search
      ? { hashtag: hashtagOf(search.hashtag), edge: search.edge, account_id: search.account_id === AUTO_ACCOUNT ? null : search.account_id }
      : undefined,
    fetchPolicy: 'network-only',
  });
  const result = data?.socialHashtagSearch;
  const columns = useMemo(() => hashtagColumns(t, formatDateTime), [t, formatDateTime]);
  const fetchRows = useMemo(() => clientTableFetch(result?.posts ?? [], (row: SocialHashtagPost) => row.caption, columns), [result, columns]);

  return (
    <Stack spacing={2} data-testid="hashtags-tab">
      <PageIntro id="marketing.socialHashtags" summary={t('marketing.socialHashtags.intro')} dismissible />
      <HashtagSearchForm busy={loading} accounts={accounts} onSubmit={setSearch} />
      {loading && <LinearProgress />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {result && !loading && (
        <Stack spacing={1} data-testid="hashtag-result">
          <Typography variant="h6" component="h2">
            {t('marketing.socialHashtags.resultTitle', { vars: { hashtag: result.hashtag, count: result.posts.length } })}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('marketing.socialHashtags.allowance', { vars: { account: result.account_name, used: result.used_this_week, limit: result.weekly_limit } })}
          </Typography>
          <DuncitTable<SocialHashtagPost>
            key={`${result.hashtag}-${result.edge}`}
            tableId="marketing-social-hashtag-posts"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            searchPlaceholder={t('marketing.socialHashtags.filter')}
            emptyText={t('marketing.socialHashtags.empty')}
            ariaLabel={t('marketing.socialHashtags.resultAria', { vars: { hashtag: result.hashtag } })}
          />
        </Stack>
      )}
    </Stack>
  );
}
