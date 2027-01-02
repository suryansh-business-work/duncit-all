import { useMemo, useState } from 'react';
import { Alert, Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { stationChipsSx, segmentedTabsSx } from './boardPhone';
import { useVenueSmartCopy } from '../pos/shared/copy';
import LoadState from '../pos/shared/LoadState';
import { useToolTab, type ToolTabControl } from '../pos/shared/useToolTab';
import { visuallyHidden } from '../pos/shared/visuallyHidden';
import { minutesOf, onStation, tabOf, type BoardTab, type StationFilter } from './board.documents';
import TicketCard from './TicketCard';
import { useOrdersBoard } from './useOrdersBoard';

const TAB_PREFIX = 'kitchen-board';
const STATIONS: readonly StationFilter[] = ['ALL', 'KITCHEN', 'BAR'];
const STATION_KEY = { ALL: 'venueSmartWebPos.kitchen.allStations', KITCHEN: 'venueSmartWebPos.common.kitchen', BAR: 'venueSmartWebPos.common.bar' } as const;

/** The board's three tabs with their counts, a station filter, and the tickets oldest first. */
export default function OwnerKitchenBoard({ venueId, tab }: Readonly<{ venueId: string; tab?: ToolTabControl }>) {
  const { t } = useVenueSmartCopy();
  const { board, error, offline, announcement, move, movingId, retry } = useOrdersBoard(venueId);
  const [station, setStation] = useState<StationFilter>('ALL');
  const counts = board?.counts;
  const items = useMemo(
    () => [
      { value: 'active' as const, label: t('venueSmartWebPos.kitchen.active', { vars: { count: counts?.active ?? 0 } }), testId: 'kitchen-tab-active' },
      { value: 'ready' as const, label: t('venueSmartWebPos.kitchen.ready', { vars: { count: counts?.ready ?? 0 } }), testId: 'kitchen-tab-ready' },
      { value: 'served' as const, label: t('venueSmartWebPos.kitchen.served', { vars: { count: counts?.served ?? 0 } }), testId: 'kitchen-tab-served' },
    ],
    [t, counts],
  );
  const tabs = useToolTab<BoardTab>({ items, fallback: 'active', control: tab });
  const cards = (board?.cards ?? []).filter((card) => tabOf(card.status) === tabs.value && onStation(card, station));

  return (
    <Stack spacing={2} data-testid="kitchen-board">
      <Box role="status" aria-live="polite" sx={visuallyHidden} data-testid="kitchen-announcer">
        {announcement}
      </Box>
      <LoadState loading={!board} error={error} onRetry={retry} testId="kitchen">
        {offline ? <Alert severity="warning">{t('venueSmartWebPos.kitchen.offline')}</Alert> : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={station}
            onChange={(_, next: StationFilter | null) => {
              if (next) setStation(next);
            }}
            aria-label={t('venueSmartWebPos.kitchen.station')}
            sx={stationChipsSx}
          >
            {STATIONS.map((each) => (
              <ToggleButton key={each} value={each} data-testid={`kitchen-station-${each}`}>
                {t(STATION_KEY[each])}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          {typeof board?.oldest_active_seconds === 'number' ? (
            <Typography variant="body2" color="text.secondary" data-testid="kitchen-oldest">
              {t('venueSmartWebPos.kitchen.oldest', { vars: { minutes: minutesOf(board.oldest_active_seconds) } })}
            </Typography>
          ) : null}
        </Stack>
        <DuncitTabs {...tabs} idPrefix={TAB_PREFIX} aria-label={t('venueSmartWebPos.kitchen.tabsLabel')} searchable={false} sx={segmentedTabsSx} />
        <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
          {cards.length === 0 ? (
            <Typography color="text.secondary" data-testid="kitchen-empty">
              {t('venueSmartWebPos.kitchen.empty')}
            </Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: (theme) => `repeat(auto-fill, minmax(${theme.spacing(32)}, 1fr))` }}>
              {cards.map((card) => (
                <TicketCard key={card.id} card={card} busy={movingId === card.id} onMove={move} />
              ))}
            </Box>
          )}
        </Box>
      </LoadState>
    </Stack>
  );
}
