import { useQuery } from '@apollo/client/react';
import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { DetailsDrawer } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { PLATFORM_LABEL } from '../copy';
import PostInsights from '../post-insights/PostInsights';
import SyncedPost from '../post-insights/SyncedPost';
import type { SocialPostInsight } from '../post-insights/queries';
import { SOCIAL_SCHEDULED_POST, type SocialScheduledPost } from '../publish.queries';
import { postMedia, sentBackNote } from '../social-post-form';
import PostChips from './PostChips';
import PostMediaGallery from './PostMediaGallery';
import PostTargets from './PostTargets';
import ScheduledPostActions from './ScheduledPostActions';
import { isOutSomewhere } from './post-status';
import { useFollowSending } from './useFollowSending';
import { whenLine } from './when-line';

interface Props {
  /** The Duncit post picked on the calendar; null when closed. */
  postId: string | null;
  onEdit: (post: SocialScheduledPost) => void;
  onClose: () => void;
}

/** Under a network, what the account there knows of the post. */
const renderSynced = ({ synced_post_id }: SocialPostInsight) => <SyncedPost postId={synced_post_id} />;

/** A text only some networks get, under what it is. */
function ExtraText({ title, text }: Readonly<{ title: string; text: string }>) {
  return (
    <Box>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
        {text}
      </Typography>
    </Box>
  );
}

type BodyProps = Pick<Props, 'onEdit' | 'onClose'> & { post: SocialScheduledPost };

/** The post itself, whole: what can be done with it, what it shows and says, and where it goes. */
function PostBody({ post, onEdit, onClose }: Readonly<BodyProps>) {
  const { t } = useTranslation();
  const reviewNote = sentBackNote(post);
  return (
    <Stack spacing={2} data-testid={`social-scheduled-${post.id}`}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <PostChips post={post} />
      </Stack>
      <ScheduledPostActions post={post} onEdit={onEdit} onRemoved={onClose} inline />
      {reviewNote && (
        <Alert severity="warning" data-testid="social-post-review-note">
          {t('marketing.social.sentBack', { vars: { note: reviewNote } })}
        </Alert>
      )}
      <PostMediaGallery media={postMedia(post)} />
      <Typography variant="body2" sx={{ whiteSpace: 'pre-line', wordBreak: 'break-word' }}>
        {post.text || EM_DASH}
      </Typography>
      {post.captions.map(({ platform, text }) => (
        <ExtraText key={platform} title={t('marketing.social.captionFor', { vars: { network: t(PLATFORM_LABEL[platform]) } })} text={text} />
      ))}
      {post.first_comment && <ExtraText title={t('marketing.social.firstComment')} text={post.first_comment} />}
      <Box>
        <PostTargets post={post} />
      </Box>
    </Stack>
  );
}

/**
 * A calendar entry opened: the whole post with everything that can be done
 * with it and, once it is out, what each network says of it. One going out
 * while it is open is followed until it lands.
 */
export default function PlannedPostDrawer({ postId, onEdit, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const query = useQuery<{ socialScheduledPost: SocialScheduledPost }>(SOCIAL_SCHEDULED_POST, {
    variables: { id: postId ?? '' },
    skip: !postId,
    fetchPolicy: 'cache-and-network',
  });
  const post = query.data?.socialScheduledPost;
  useFollowSending(post?.status === 'PUBLISHING', query);

  const edit = (picked: SocialScheduledPost) => {
    onClose();
    onEdit(picked);
  };

  return (
    <DetailsDrawer
      open={!!postId}
      title={t('marketing.social.plannedPost')}
      subtitle={post ? whenLine(post, t, formatDateTime) : undefined}
      closeLabel={t('shell.common.close')}
      onClose={onClose}
    >
      {query.loading && !post && <LinearProgress aria-label={t('marketing.postInsights.loadingPost')} />}
      {query.error && <Alert severity="error">{parseApiError(query.error)}</Alert>}
      {post && (
        <Stack spacing={3}>
          <PostBody post={post} onEdit={edit} onClose={onClose} />
          {isOutSomewhere(post) ? (
            <PostInsights kind="PLANNED" id={post.id} under={renderSynced} />
          ) : (
            <Alert severity="info" data-testid="post-insights-later">
              {t('marketing.postInsights.later')}
            </Alert>
          )}
        </Stack>
      )}
    </DetailsDrawer>
  );
}
