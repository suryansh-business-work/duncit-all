import { Box, Stack, Typography } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';
import { isVideoMedia, videoSourceUrl, type StoredMedia } from '@duncit/utils';
import WholePicture from '../../components/WholePicture';

interface Props {
  media?: Readonly<StoredMedia> | null;
  title: string;
  /** "Pod booking · 2 seats". */
  kind: string;
  seatsText: string;
  whenWhere: string;
  amount: string;
}

/** The booking in one line: its picture, its name, its seats and what it costs. */
export default function OrderSummaryHeader({ media, title, kind, seatsText, whenWhere, amount }: Readonly<Props>) {
  const isVideo = isVideoMedia(media);
  const url = media?.url;

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
      {url && (
        <Box sx={{ position: 'relative', width: 64, height: 64, flexShrink: 0, borderRadius: `${radii.xs}px`, overflow: 'hidden', bgcolor: 'action.hover' }}>
          {isVideo ? (
            <Box component="video" src={videoSourceUrl(url)} autoPlay muted loop playsInline sx={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
          ) : (
            <WholePicture src={url} />
          )}
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography data-testid="order-summary-title" noWrap sx={{ fontSize: 16, fontWeight: 600 }}>{title}</Typography>
        {whenWhere && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {whenWhere}
          </Typography>
        )}
        <Typography variant="body2" data-testid="order-summary-seats" sx={{ color: 'text.secondary', mt: `${spacing.xs}px` }}>
          {kind ? `${kind} · ${seatsText}` : seatsText}
        </Typography>
      </Box>
      <Typography data-testid="order-summary-amount" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{amount}</Typography>
    </Stack>
  );
}
