import type { ReactNode } from 'react';
import { Alert, Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import { EM_DASH } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import PostTypeChip from '../../../social-accounts-page/publish/PostTypeChip';
import { MediaCountChip, MediaThumb } from '../../../social-accounts-page/publish/PostMediaStrip';
import PlatformChecks from '../../../social-accounts-page/social-post-form/PlatformChecks';
import type { SocialChannel } from '../../channels';
import { useCampaignNumbers } from '../../rates';
import { linksOf } from './post-list';
import { awaitsReel, postProblems, type CampaignPostValues } from './post-values';

interface Props {
  channel: SocialChannel;
  post: CampaignPostValues;
  /** Its place among them, from 1. */
  n: number;
  /** When the campaign is booked for, once it is. */
  at?: string;
  /** What can be done with it. */
  actions?: ReactNode;
}

const CLAMP = { whiteSpace: 'pre-line', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const;

/** Why it cannot go out yet, and what it was still meant to have. */
function Lacks({ ready, lines }: Readonly<{ ready: boolean; lines: readonly string[] }>) {
  return (
    <Alert severity={ready ? 'info' : 'warning'} role="note">
      <Box component="ul" sx={{ m: 0, pl: 2 }}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </Box>
    </Alert>
  );
}

/** One post as it stands: what it shows and says, when it goes, what the network will make of it, and what it still lacks. */
export default function PostSummary({ channel, post, n, at = '', actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { text, media, post_type, collaborators, scheduled_at } = post;
  const problems = postProblems(t, channel, post);
  const ready = problems.length === 0;
  const lacks = awaitsReel(channel, post) ? [...problems, t('marketing.campaigns.social.posts.addReel')] : problems;
  const links = linksOf(post).length;
  const cover = media.at(0);
  const time = scheduled_at || at;
  const when = time ? t('marketing.social.goesOutAt', { vars: { when: formatDateTime(time) } }) : t('marketing.campaigns.social.posts.withCampaign');

  return (
    <Card variant="outlined" data-testid={`campaign-post-${n}`}>
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {cover && <MediaThumb item={cover} />}
          <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle2" component="h3">
                {t('marketing.campaigns.social.posts.number', { vars: { n } })}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                color={ready ? 'success' : 'warning'}
                label={ready ? t('marketing.campaigns.social.posts.ready') : t('marketing.campaigns.social.posts.notReady')}
              />
              {media.length > 1 && <MediaCountChip count={media.length} />}
              <PostTypeChip type={post_type} />
              {links > 0 && (
                <Chip size="small" variant="outlined" icon={<LinkIcon />} label={t('marketing.campaigns.social.posts.links', { count: links, vars: { n: numbers.count(links) } })} />
              )}
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {when}
              </Typography>
            </Stack>
            <Typography variant="body2" sx={CLAMP}>
              {text || EM_DASH}
            </Typography>
            <PlatformChecks platforms={[channel]} text={text} mediaCount={media.length} collaboratorCount={collaborators.length} />
            {lacks.length > 0 && <Lacks ready={ready} lines={lacks} />}
          </Stack>
          {actions}
        </Stack>
      </CardContent>
    </Card>
  );
}
