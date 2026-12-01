import type { ReactNode } from 'react';
import { Alert, Box, Card, CardContent, Checkbox, Stack, Typography } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialScheduledPost } from '../publish.queries';
import { keyOf, plannerPostOf, usePlanner } from '../planner/planner';
import { postMedia, sentBackNote } from '../social-post-form';
import PostChips from './PostChips';
import { MediaThumb } from './PostMediaStrip';
import PostTargets from './PostTargets';
import ScheduledPostActions from './ScheduledPostActions';
import { whenLine } from './when-line';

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
  const [cover] = postMedia(post);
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
              <PostChips post={post} />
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
            <PostTargets post={post} />
          </Box>
          {onEdit && <ScheduledPostActions post={post} onEdit={onEdit} onRemoved={onRemoved} />}
        </Stack>
      </CardContent>
    </Card>
  );
}
