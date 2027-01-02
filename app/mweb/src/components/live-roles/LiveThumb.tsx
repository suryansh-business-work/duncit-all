import { Box } from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl } from '@duncit/utils';
import { SOFT } from './liveStyles';

/** Asked of the image server at about three times the drawn size, for dense screens. */
const SOURCE_WIDTH = 160;

/** A live pod's picture, square; the calendar mark where it has none. */
export default function LiveThumb({ url, size }: Readonly<{ url: string | null | undefined; size: number }>) {
  const uri = imageSourceUrl(url, SOURCE_WIDTH);
  return (
    <Box
      component="span"
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: `${radii.xs}px`,
        overflow: 'hidden',
        display: 'grid',
        placeItems: 'center',
        bgcolor: SOFT,
        color: 'text.secondary',
      }}
    >
      {uri ? (
        <Box component="img" data-testid="live-thumb" src={uri} alt="" sx={{ width: size, height: size, objectFit: 'cover' }} />
      ) : (
        <EventIcon aria-hidden sx={{ fontSize: size / 2 }} />
      )}
    </Box>
  );
}
