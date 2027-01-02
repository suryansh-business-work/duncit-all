import { Box, Card, CardActionArea, CardMedia, Stack, Typography } from '@mui/material';
import EventIcon from '@mui/icons-material/EventRounded';
import BookmarkRoundedIcon from '@mui/icons-material/BookmarkRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { radii } from '@duncit/auth-tokens';
import { isVideoMedia, videoSourceUrl } from '@duncit/utils';
import type { SavedPod } from './queries';
import { usePodCardText } from '../../hooks/usePodCardText';
import { useTranslation } from '../../i18n/useTranslation';
import { formatDateTime } from '../../utils/dateFormat';

/** A square thumb with a photo's corners. */
const MEDIA_SX = { width: 56, height: 56, borderRadius: `${radii.xs}px`, flex: '0 0 auto' } as const;

function Thumb({ pod }: Readonly<{ pod: SavedPod }>) {
  const media = pod.pod_images_and_videos?.[0];
  if (!media?.url) {
    return (
      <Box sx={{ ...MEDIA_SX, bgcolor: 'action.hover', color: 'secondary.main', display: 'grid', placeItems: 'center' }}>
        <EventIcon />
      </Box>
    );
  }
  const isVideo = isVideoMedia(media);
  return (
    <CardMedia
      component={isVideo ? 'video' : 'img'}
      image={isVideo ? undefined : media.url}
      alt=""
      src={isVideo ? videoSourceUrl(media.url) : undefined}
      sx={{ ...MEDIA_SX, objectFit: 'cover', bgcolor: 'action.hover' }}
    />
  );
}

interface Props {
  pod: SavedPod;
  onOpen: (pod: SavedPod) => void;
  onUnsave: (pod: SavedPod) => void;
  busy?: boolean;
}

/** One compact saved pod: thumb, title, when and what it costs, and a bookmark
 * that removes it. Native twin: components/library/SavedPodRow. */
export default function SavedItemCard({ pod, onOpen, onUnsave, busy = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const text = usePodCardText(pod);
  const date = pod.pod_date_time ? formatDateTime(pod.pod_date_time) : 'Date pending';
  const meta = [
    date,
    pod.place_label,
    pod.place_detail,
    pod.zone_name,
    text.priceText,
    pod.no_of_spots ? text.spotsText : '',
    text.joiningText,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card data-testid={`saved-item-card-${pod.id}`}>
      <Stack direction="row" sx={{ alignItems: 'center', pr: 1 }}>
        <CardActionArea
          data-testid={`saved-item-card-${pod.id}-action`}
          onClick={() => onOpen(pod)}
          sx={{ flex: 1, minWidth: 0 }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', p: 1.5 }}>
            <Thumb pod={pod} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography noWrap sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                {pod.pod_title}
              </Typography>
              {pod.pod_description && (
                <Typography variant="caption" noWrap component="p" sx={{ color: 'text.secondary' }}>
                  {pod.pod_description}
                </Typography>
              )}
              <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.8125rem' }}>
                {meta}
              </Typography>
            </Box>
          </Stack>
        </CardActionArea>
        <DuncitIconButton
          data-testid={`saved-item-card-${pod.id}-unsave`}
          aria-label={t('mweb.saved.removeFromSaved', { vars: { title: pod.pod_title } })}
          disabled={busy}
          onClick={() => onUnsave(pod)}
          sx={{ width: 44, height: 44 }}
        >
          <BookmarkRoundedIcon />
        </DuncitIconButton>
      </Stack>
    </Card>
  );
}
