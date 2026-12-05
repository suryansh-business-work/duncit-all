import { Box, Skeleton, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';

const TILE_KEYS = Array.from({ length: 9 }, (_, i) => `tile-${i}`);
const STEP_WIDTHS = ['100%', '84%', '68%', '52%'];

/** The funnel's shape while it loads, so the page does not jump when the numbers arrive. */
export default function FunnelSkeleton() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} role="status" aria-label={t('crmFunnel.funnel.loading')} data-testid="funnel-loading">
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(9, minmax(0, 1fr))' } }}>
        {TILE_KEYS.map((key) => (
          <Skeleton key={key} variant="rounded" height={72} />
        ))}
      </Box>
      <Stack spacing={1} sx={{ alignItems: 'center' }}>
        {STEP_WIDTHS.map((width) => (
          <Skeleton key={width} variant="rounded" height={56} width={width} />
        ))}
      </Stack>
    </Stack>
  );
}
