import { useMutation } from '@apollo/client/react';
import { Alert, AlertTitle, Box, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { channelLabel } from '../../labels';
import { useCampaignNumbers } from '../../rates';
import { ACKNOWLEDGE_SOCIAL_CAMPAIGN_DELETIONS, SOCIAL_CAMPAIGN_DELETED, type SocialCampaignInsights, type SocialCampaignPostInsights } from '../queries';

interface DeletedPost extends SocialCampaignPostInsights {
  deleted_at: string;
}

const isDeleted = (post: SocialCampaignPostInsights): post is DeletedPost => post.deleted_at !== null;

/** One post that is gone: which it was, and between when and when it went. */
function DeletedLine({ post }: Readonly<{ post: DeletedPost }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const gone = formatDateTime(post.deleted_at);
  const when = post.last_seen_at
    ? t('marketing.campaigns.social.deleted.between', { vars: { seen: formatDateTime(post.last_seen_at), gone } })
    : t('marketing.campaigns.social.deleted.found', { vars: { gone } });
  return (
    <li>
      <Typography variant="body2" component="span" noWrap sx={{ display: 'block', fontWeight: 'fontWeightBold' }}>
        {post.text || t('marketing.social.plannedPost')}
      </Typography>
      <Typography variant="body2" component="span">
        {[post.account_name, when].filter(Boolean).join(' · ')}
      </Typography>
    </li>
  );
}

/** The posts somebody took down on the network, and that the network does not say who. Until it is acknowledged, the sidebar counts them. */
export default function DeletedPosts({ insights }: Readonly<{ insights: SocialCampaignInsights }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const [acknowledge, { loading }] = useMutation(ACKNOWLEDGE_SOCIAL_CAMPAIGN_DELETIONS, {
    variables: { id: insights.id },
    refetchQueries: [{ query: SOCIAL_CAMPAIGN_DELETED }],
  });
  const deleted = insights.posts.filter(isDeleted);
  if (deleted.length === 0) return null;

  const isNews = deleted.some((post) => post.deletion_acknowledged_at === null);
  const network = channelLabel(t, insights.channel);
  const gotIt = async () => {
    try {
      await acknowledge();
      notifySuccess(t('marketing.campaigns.social.deleted.seen'));
    } catch (error) {
      notifyError(parseApiError(error, t('marketing.campaigns.social.deleted.failed')));
    }
  };

  return (
    <Alert
      severity={isNews ? 'error' : 'warning'}
      data-testid="social-deleted"
      action={
        isNews && (
          <DuncitButton size="small" color="inherit" loading={loading} onClick={gotIt}>
            {t('marketing.campaigns.social.deleted.gotIt')}
          </DuncitButton>
        )
      }
    >
      <AlertTitle>{t('marketing.campaigns.social.deleted.title', { count: deleted.length, vars: { n: numbers.count(deleted.length), network } })}</AlertTitle>
      <Box component="ul" sx={{ m: 0, mb: 1, pl: 2 }}>
        {deleted.map((post) => (
          <DeletedLine key={`${post.post_id}-${post.account_id}`} post={post} />
        ))}
      </Box>
      <Typography variant="body2">{t('marketing.campaigns.social.deleted.who', { vars: { network } })}</Typography>
    </Alert>
  );
}
