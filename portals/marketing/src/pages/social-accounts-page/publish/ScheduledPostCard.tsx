import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Card, CardContent, Checkbox, Chip, Link, Stack, Typography } from '@mui/material';
import CampaignIcon from '@mui/icons-material/Campaign';
import { EM_DASH } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { campaignPath } from '../../campaigns/channels';
import PlatformIcon from '../PlatformIcon';
import { PUBLISH_STATUS_COLORS, PUBLISH_STATUS_LABEL, TARGET_STATUS_COLORS, TARGET_STATUS_LABEL } from '../copy';
import type { SocialPostCampaign, SocialPublishTarget, SocialScheduledPost } from '../publish.queries';
import { keyOf, plannerPostOf, usePlanner } from '../planner/planner';
import QualityChip from '../planner/quality/QualityChip';
import { postMedia, sentBackNote } from '../social-post-form';
import { MediaCountChip, MediaThumb } from './PostMediaStrip';
import PostTypeChip from './PostTypeChip';
import ScheduledPostActions from './ScheduledPostActions';
import TargetNotes from './TargetNotes';

type Translate = ReturnType<typeof useTranslation>['t'];

/** One line saying when: going out at, went out at, or not dated yet. */
function whenLine(post: SocialScheduledPost, t: Translate, formatDateTime: (value: string) => string): string {
  if (post.published_at) return t('marketing.social.sentAt', { vars: { when: formatDateTime(post.published_at) } });
  if (post.scheduled_at) return t('marketing.social.goesOutAt', { vars: { when: formatDateTime(post.scheduled_at) } });
  return t('marketing.social.noDateYet');
}

/** A network the post went to — a link to it there once it is out. */
function TargetChip({ target, label }: Readonly<{ target: SocialPublishTarget; label: string }>) {
  const common = {
    size: 'small',
    variant: 'outlined',
    color: TARGET_STATUS_COLORS[target.status],
    icon: <PlatformIcon platform={target.platform} fontSize="small" />,
    label,
  } as const;
  if (!target.permalink) return <Chip {...common} />;
  // The link wraps a plain chip, so there is one interactive element and it has content.
  return (
    <Link href={target.permalink} target="_blank" rel="noopener noreferrer" underline="none">
      <Chip {...common} sx={{ cursor: 'pointer' }} />
    </Link>
  );
}

/** The campaign a post is part of, and the way there. */
function CampaignChip({ campaign }: Readonly<{ campaign: SocialPostCampaign }>) {
  const { t } = useTranslation();
  return (
    <Link component={RouterLink} to={campaignPath(campaign.channel, campaign.id)} underline="none">
      <Chip size="small" variant="outlined" icon={<CampaignIcon />} label={t('marketing.campaigns.social.partOf', { vars: { name: campaign.name } })} sx={{ cursor: 'pointer' }} />
    </Link>
  );
}

/** Ticks the post while posts are being selected. */
function PickBox({ post }: Readonly<{ post: SocialScheduledPost }>) {
  const { t } = useTranslation();
  const planner = usePlanner();
  if (!planner?.picked) return null;
  const placed = plannerPostOf(post);
  return (
    <Checkbox
      checked={planner.picked.has(keyOf(placed))}
      onChange={() => planner.toggle(placed)}
      slotProps={{ input: { 'aria-label': t('marketing.planner.selectPost', { vars: { post: post.text || t('marketing.planner.noText') } }) } }}
      sx={{ alignSelf: 'flex-start' }}
    />
  );
}

interface Props {
  post: SocialScheduledPost;
  /** What can be done with it goes beside it, the composer's Edit among it; left out, the card only shows. */
  onEdit?: (post: SocialScheduledPost) => void;
  /** Called after the post is deleted, so a dialog around the card can close. */
  onRemoved?: () => void;
  /** When it goes, where that is not the post's own to say. */
  when?: string;
  /** Its name above the card's text, among several. */
  heading?: ReactNode;
}

/** A post written in Duncit: when it goes (or went), where, and how each network took it. */
export default function ScheduledPostCard({ post, onEdit, onRemoved, when, heading }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const planner = usePlanner();
  const media = postMedia(post);
  const cover = media[0];
  const reviewNote = sentBackNote(post);

  return (
    <Card variant="outlined" data-testid={`social-scheduled-${post.id}`}>
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <PickBox post={post} />
          {cover && <MediaThumb item={cover} />}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {heading}
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}>
              <StatusChip status={post.status} colorMap={PUBLISH_STATUS_COLORS} label={t(PUBLISH_STATUS_LABEL[post.status])} />
              {media.length > 1 && <MediaCountChip count={media.length} />}
              <PostTypeChip type={post.post_type} />
              {post.campaign && <CampaignChip campaign={post.campaign} />}
              {planner && <QualityChip mark={post.quality} minScore={planner.minScore} />}
              {post.labels.map((label) => (
                <Chip key={label} size="small" variant="outlined" label={label} data-testid="social-post-label" />
              ))}
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {when ?? whenLine(post, t, formatDateTime)}
              </Typography>
            </Stack>
            {reviewNote && (
              <Alert severity="warning" sx={{ mb: 1 }} data-testid="social-post-review-note">
                {t('marketing.social.sentBack', { vars: { note: reviewNote } })}
              </Alert>
            )}
            <Typography variant="body2" sx={{ whiteSpace: 'pre-line', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {post.text || EM_DASH}
            </Typography>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 1 }}>
              {post.targets.map((target) => (
                <TargetChip key={target.account_id} target={target} label={`${target.account_name} · ${t(TARGET_STATUS_LABEL[target.status])}`} />
              ))}
            </Stack>
            {post.collaborators.length > 0 && (
              <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.5 }} data-testid="social-post-collaborators-line">
                {t('marketing.social.withCollaborators', { vars: { handles: post.collaborators.map((handle) => `@${handle}`).join(', ') } })}
              </Typography>
            )}
            <TargetNotes targets={post.targets} />
          </Box>
          {onEdit && <ScheduledPostActions post={post} onEdit={onEdit} onRemoved={onRemoved} />}
        </Stack>
      </CardContent>
    </Card>
  );
}
