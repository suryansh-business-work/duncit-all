import { Box } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { brandAnalyticsTiles } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { BrandAnalytics } from './queries';

/** The headline figures, zeros included — an empty window still reads as one. */
export function KpiTiles({ analytics }: Readonly<{ analytics: BrandAnalytics }>) {
  const { t } = useTranslation();
  const tiles = brandAnalyticsTiles(t, analytics);
  return (
    <Box
      component="ul"
      sx={(theme) => ({
        display: 'grid',
        gap: 2,
        gridTemplateColumns: `repeat(auto-fill,minmax(${theme.spacing(22)},1fr))`,
        listStyle: 'none',
        m: 0,
        p: 0,
      })}
    >
      {tiles.map((tile) => (
        <Box component="li" key={tile.id} sx={{ minWidth: 0 }}>
          <StatCard
            label={tile.label}
            value={tile.value}
            testId={`brand-analytics-tile-${tile.id}`}
            sx={{ height: '100%' }}
          />
        </Box>
      ))}
    </Box>
  );
}
