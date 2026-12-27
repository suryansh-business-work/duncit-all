import EventIcon from '@mui/icons-material/EventRounded';
import { Box, Card, CardMedia, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { coverImageUrl } from '@duncit/utils';
import LocalityChip from '../../components/LocalityChip';
import { useTranslation } from '../../i18n/useTranslation';
import { formatDate } from '../../utils/dateFormat';
import { podPriceLabel } from '../../utils/podPrice';

interface Props {
  pod: any;
  priceFormat: (value: number) => string;
  onOpen: (id: string) => void;
}

const MEDIA_HEIGHT = 104;
/** The locality chip's row (24px chip + its 6px gap), taken off the photo so a
 * card with the chip is as tall as one without it. */
const LOCALITY_ROW = 30;

/**
 * Compact fixed-width pod card used inside the horizontal Pods Schedule rails —
 * the Home pod card's look in a narrow frame: the photo inside the padding
 * with a small date pill over its top-left, the title, and a green price pill
 * that opens the pod, then the pod's locality chip.
 */
export default function ClubPodRailCard({ pod, priceFormat, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const cover = coverImageUrl(pod.pod_images_and_videos);
  const dateLabel = formatDate(pod.pod_date_time).toUpperCase() || 'TBA';
  const hasLocality = Boolean(pod.locality?.trim());
  // 18px media corners inside the card's padding, like the Home pod card.
  const mediaSx = { height: MEDIA_HEIGHT - (hasLocality ? LOCALITY_ROW : 0), borderRadius: '18px' };

  return (
    <Card data-testid={`pod-card-${pod.id}`} sx={{ width: 180, flex: '0 0 auto', p: 1 }}>
      <Box sx={{ position: 'relative' }}>
        {cover ? (
          <CardMedia component="img" image={cover} alt={pod.pod_title} sx={{ ...mediaSx, objectFit: 'cover' }} />
        ) : (
          <Box sx={{ ...mediaSx, display: 'grid', placeItems: 'center', bgcolor: 'action.hover', color: 'secondary.main' }}>
            <EventIcon />
          </Box>
        )}
        <Typography
          sx={{
            position: 'absolute',
            top: 8,
            left: 8,
            px: 1,
            py: 0.25,
            borderRadius: 999,
            bgcolor: 'background.paper',
            color: 'text.primary',
            fontSize: '0.6875rem',
            fontWeight: 600,
          }}
        >
          {dateLabel}
        </Typography>
      </Box>
      <Box sx={{ px: 0.5, pt: 1 }}>
        <Typography
          sx={{
            fontSize: '0.875rem',
            fontWeight: 600,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            lineHeight: 1.25,
            minHeight: 35
          }}>
          {pod.pod_title}
        </Typography>
        <DuncitButton
          data-testid={`pod-card-${pod.id}-price`}
          fullWidth
          size="small"
          variant="contained"
          onClick={() => onOpen(pod.id)}
          sx={{ mt: 1, minHeight: 36 }}
        >
          {podPriceLabel(pod, priceFormat, t)}
        </DuncitButton>
        {hasLocality && (
          <Box sx={{ display: 'flex', mt: 0.75 }}>
            <LocalityChip locality={pod.locality} testId="pod-card-locality" />
          </Box>
        )}
      </Box>
    </Card>
  );
}
