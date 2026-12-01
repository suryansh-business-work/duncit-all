import { Link as RouterLink } from 'react-router';
import { Chip, Link } from '@mui/material';
import CampaignIcon from '@mui/icons-material/Campaign';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { campaignPath } from '../../campaigns/channels';
import { PUBLISH_STATUS_COLORS, PUBLISH_STATUS_LABEL } from '../copy';
import { usePlanner } from '../planner/planner';
import QualityChip from '../planner/quality/QualityChip';
import type { SocialPostCampaign, SocialScheduledPost } from '../publish.queries';
import { postMedia } from '../social-post-form';
import { MediaCountChip } from './PostMediaStrip';
import PostTypeChip from './PostTypeChip';

/** The campaign a post is part of, and the way there. */
function CampaignChip({ campaign }: Readonly<{ campaign: SocialPostCampaign }>) {
  const { t } = useTranslation();
  return (
    <Link component={RouterLink} to={campaignPath(campaign.channel, campaign.id)} underline="none">
      <Chip size="small" variant="outlined" icon={<CampaignIcon />} label={t('marketing.campaigns.social.partOf', { vars: { name: campaign.name } })} sx={{ cursor: 'pointer' }} />
    </Link>
  );
}

/** What a post is, at a glance: where it stands, its kind, its campaign, its quality and its labels. */
export default function PostChips({ post }: Readonly<{ post: SocialScheduledPost }>) {
  const { t } = useTranslation();
  const planner = usePlanner();
  const mediaCount = postMedia(post).length;
  return (
    <>
      <StatusChip status={post.status} colorMap={PUBLISH_STATUS_COLORS} label={t(PUBLISH_STATUS_LABEL[post.status])} />
      {mediaCount > 1 && <MediaCountChip count={mediaCount} />}
      <PostTypeChip type={post.post_type} />
      {post.campaign && <CampaignChip campaign={post.campaign} />}
      {planner && <QualityChip mark={post.quality} minScore={planner.minScore} />}
      {post.labels.map((label) => (
        <Chip key={label} size="small" variant="outlined" label={label} data-testid="social-post-label" />
      ))}
    </>
  );
}
