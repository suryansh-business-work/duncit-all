import { useCallback } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { InfoRow, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import PostMediaStrip from '../../social-accounts-page/publish/PostMediaStrip';
import ScheduledPostCard from '../../social-accounts-page/publish/ScheduledPostCard';
import { postMedia } from '../../social-accounts-page/social-post-form';
import { actionLabel } from '../labels';
import { CAMPAIGN_DETAIL } from '../queries';
import type { ContentPanelProps } from '../registry';
import { ACTION_ICONS, useCampaignActions } from '../shared/useCampaignActions';
import { inOrder } from './posts/post-values';
import { SOCIAL_CAMPAIGN, type SocialCampaignPost, type SocialCampaignSource } from './queries';

/** A campaign going out is read again this often: each of its posts says how far it got. */
const POLL_MS = 10_000;

/** One post: where it is out and why it is not, all it shows, and what goes under it. */
function CampaignPost({ post, n }: Readonly<{ post: SocialCampaignPost; n: number }>) {
  const { t } = useTranslation();
  const media = postMedia(post);
  const follows = post.status === 'DRAFT' && !post.scheduled_at;

  return (
    <Stack spacing={1.5}>
      <ScheduledPostCard
        // The page is the campaign's own: no chip says so again.
        post={{ ...post, campaign: null }}
        when={follows ? t('marketing.campaigns.social.posts.withCampaign') : undefined}
        heading={
          <Typography variant="subtitle2" component="h3" gutterBottom>
            {t('marketing.campaigns.social.posts.number', { vars: { n } })}
          </Typography>
        }
      />
      {media.length > 1 && <PostMediaStrip media={media} />}
      {post.first_comment && <InfoRow label={t('marketing.social.firstComment')} value={post.first_comment} />}
    </Stack>
  );
}

/** A campaign's posts as they were planned and as they went out. What a network refused can be tried again. */
export default function SocialContentPanel({ campaignId, detail }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { campaign } = detail;
  const { data, loading, error, refetch } = useQuery<{ campaignDetail: SocialCampaignSource }>(SOCIAL_CAMPAIGN, {
    variables: { channel: campaign.channel, id: campaignId },
    fetchPolicy: 'no-cache',
    pollInterval: campaign.state === 'SENDING' ? POLL_MS : 0,
  });
  const social = data?.campaignDetail.social;
  // The posts here, and the page around them.
  const again = useCallback(() => Promise.allSettled([refetch(), client.refetchQueries({ include: [CAMPAIGN_DETAIL] })]), [client, refetch]);
  const { run, busy } = useCampaignActions(again);

  return (
    <QueryGuard
      loading={loading && !data}
      error={data ? undefined : error}
      errorText={parseApiError(error, t('marketing.campaigns.loadFailed'))}
      notFound={!social?.posts.length}
      notFoundText={t('marketing.campaigns.social.posts.none')}
    >
      {() =>
        social && (
          <Stack spacing={2}>
            {campaign.actions.includes('RETRY') && (
              <Alert
                severity="error"
                action={
                  <DuncitButton size="small" color="inherit" startIcon={ACTION_ICONS.RETRY} disabled={busy} onClick={() => run('RETRY', campaign)}>
                    {actionLabel(t, 'RETRY')}
                  </DuncitButton>
                }
              >
                {t('marketing.campaigns.social.content.failed')}
              </Alert>
            )}
            <SectionCard title={t('marketing.social.tabPosts')}>
              <Stack spacing={2}>
                {social.goal && <InfoRow label={t('marketing.campaigns.social.goal.label')} value={social.goal} />}
                <Stack component="ol" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="campaign-posts">
                  {inOrder(social).map((post, index) => (
                    <Box component="li" key={post.id}>
                      <CampaignPost post={post} n={index + 1} />
                    </Box>
                  ))}
                </Stack>
              </Stack>
            </SectionCard>
          </Stack>
        )
      }
    </QueryGuard>
  );
}
