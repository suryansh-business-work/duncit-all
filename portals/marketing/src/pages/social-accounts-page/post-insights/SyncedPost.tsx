import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import PostDetailSections from '../posts/PostDetailSections';
import { SOCIAL_POST, type SocialPostDetail } from '../queries';

/** What the account's sync knows of a post on one network; before it has read the post, that it will. */
export default function SyncedPost({ postId }: Readonly<{ postId: string | null }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ socialPost: SocialPostDetail }>(SOCIAL_POST, {
    variables: { id: postId ?? '' },
    skip: !postId,
    fetchPolicy: 'cache-and-network',
  });
  if (!postId) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="post-insights-unsynced">
        {t('marketing.postInsights.unsynced')}
      </Typography>
    );
  }
  if (data) return <PostDetailSections detail={data.socialPost} />;
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  return <LinearProgress aria-label={t('marketing.postInsights.loadingPost')} />;
}
