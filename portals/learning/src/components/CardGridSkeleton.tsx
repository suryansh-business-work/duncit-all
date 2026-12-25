import { Box, Card, Skeleton, Stack } from '@mui/material';
import { CARD_GRID_SX } from './cardGrid';

/** One placeholder shaped like a video card: the 16:9 thumbnail, two lines of words and the bar. */
function CardSkeleton() {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }} data-testid="video-card-skeleton">
      <Skeleton variant="rectangular" sx={{ width: 1, height: 'auto', aspectRatio: '16 / 9' }} />
      <Stack spacing={0.5} sx={{ p: 1.5 }}>
        <Skeleton variant="text" />
        <Skeleton variant="text" sx={{ width: '60%' }} />
        <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(0.75) }} />
      </Stack>
    </Card>
  );
}

/** Where the cards will be while they load. */
export default function CardGridSkeleton({ label, count = 4 }: Readonly<{ label: string; count?: number }>) {
  return (
    <Box sx={CARD_GRID_SX} role="status" aria-label={label}>
      {Array.from({ length: count }, (_, index) => (
        <CardSkeleton key={index} />
      ))}
    </Box>
  );
}
