import { Box, Card, CardContent, Stack } from '@mui/material';
import { SeeMoreFold } from '@duncit/ui';
import {
  formatMoney,
  splitVenueOwnerStatTiles,
  type VenueOwnerStatKey,
  type VenueOwnerStats,
  type VenueOwnerStatTile,
} from '@duncit/utils';
import SectionHeader from '../../components/SectionHeader';
import { FigureTile } from '../../components/studio-pods';
import { useTranslation } from '../../i18n/useTranslation';

/** Money as INR, counts as plain integers — the tile says which it is. */
function tileValue(tile: VenueOwnerStatTile): string {
  if (tile.kind === 'money') return formatMoney(tile.value);
  return String(tile.value);
}

/** Two tiles a row, so the four key tiles read as a square on a phone. */
const GRID_SX = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 } as const;

/**
 * "Slot earnings" — the `venueOwnerStats` figures for the selected venue: the
 * four key tiles, and the other two under "See more", split, ordered and
 * formatted by the shared helper so this strip reads the same as the Partners
 * dashboard and the native screen (rules 27 + 40).
 */
export default function VenueOwnerStatsStrip({ stats }: Readonly<{ stats: VenueOwnerStats }>) {
  const { t } = useTranslation();
  const { key, more } = splitVenueOwnerStatTiles(stats);
  // Written out as literals so the shipped-key gate sees each one (rule 38).
  const labels: Record<VenueOwnerStatKey, string> = {
    potential_earning: t('mweb.venueManagePage.potentialEarning'),
    booked_earning: t('mweb.venueManagePage.bookedEarning'),
    upcoming_slots: t('mweb.venueManagePage.upcomingSlots'),
    booked_slots: t('mweb.venueManagePage.bookedSlots'),
    pending_requests: t('mweb.venueManagePage.pendingRequests'),
    total_capacity: t('mweb.venueManagePage.totalCapacity'),
  };
  const grid = (tiles: VenueOwnerStatTile[]) => (
    <Box sx={GRID_SX}>
      {tiles.map((tile) => (
        <FigureTile key={tile.key} testId={`venue-slot-earnings-${tile.key}`} label={labels[tile.key]} value={tileValue(tile)} />
      ))}
    </Box>
  );

  return (
    <Stack spacing={1.5} data-testid="venue-slot-earnings">
      <SectionHeader testId="venue-slot-earnings-header" title={t('mweb.venueManagePage.slotEarnings')} />
      <Card>
        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
          <SeeMoreFold
            spacing={1}
            more={grid(more)}
            moreLabel={t('studioMenu.seeMore')}
            lessLabel={t('studioMenu.seeLess')}
            testId="venue-slot-earnings-more"
          >
            {grid(key)}
          </SeeMoreFold>
        </CardContent>
      </Card>
    </Stack>
  );
}
