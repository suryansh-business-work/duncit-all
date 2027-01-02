import { Alert, Box, Stack, Typography } from '@mui/material';
import { formatCount } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { HostEventRequestCounts } from './queries';

/** Each tile: its count field and its label — literal keys, so the copy gate sees each one. */
const TILES: ReadonlyArray<{ id: keyof HostEventRequestCounts; label: string }> = [
  { id: 'total', label: 'publicPage.eventRequests.total' },
  { id: 'open', label: 'publicPage.eventRequests.statusOpen' },
  { id: 'accepted', label: 'publicPage.eventRequests.statusAccepted' },
  { id: 'countered', label: 'publicPage.eventRequests.statusCountered' },
  { id: 'rejected', label: 'publicPage.eventRequests.statusRejected' },
  { id: 'fulfilled', label: 'publicPage.eventRequests.statusFulfilled' },
  { id: 'dismissed', label: 'publicPage.eventRequests.statusDismissed' },
];

/** The total is the one solid chip; each status sits on the soft fill. */
const TOTAL_SX = { bgcolor: 'primary.main', color: 'primary.contrastText' } as const;
const SOFT_SX = { bgcolor: 'var(--duncit-soft)' } as const;

/**
 * Every status's count and the total — the Partner app's EventRequestCountTiles
 * and native's, from one read so they always reconcile. A failed read says so.
 */
export default function HostEventRequestCountTiles({ counts, failed }: Readonly<{ counts: HostEventRequestCounts | null; failed: boolean }>) {
  const { t } = useTranslation();
  if (failed) {
    return (
      <Alert severity="warning" data-testid="host-event-requests-counts-failed">
        {t('publicPage.eventRequests.countsFailed')}
      </Alert>
    );
  }
  return (
    <Stack component="ul" direction="row" useFlexGap sx={{ listStyle: 'none', m: 0, p: 0, flexWrap: 'wrap', gap: 1 }}>
      {TILES.map((tile) => (
        <Box
          component="li"
          key={tile.id}
          data-testid={`host-event-requests-tile-${tile.id}`}
          sx={{ px: 2, py: 1, borderRadius: 999, ...(tile.id === 'total' ? TOTAL_SX : SOFT_SX) }}
        >
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {`${t(tile.label)} ${formatCount(counts?.[tile.id] ?? 0)}`}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}
