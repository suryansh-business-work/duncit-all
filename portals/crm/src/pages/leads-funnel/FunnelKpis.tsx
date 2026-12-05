import { Box, Tooltip } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation, type Translate } from '@duncit/shell';
import type { FunnelTotals } from '../../api/leadStages.gql';
import LeadStatTile from '../../components/LeadStatTile';
import { daysText, oneDecimal, percentText } from './funnelFormat';

interface Tile {
  key: string;
  label: string;
  value: string;
  hint?: string;
}

const tilesOf = (t: Translate, totals: FunnelTotals): Tile[] => {
  const tile = (key: string, value: string, hinted = false): Tile => ({
    key,
    label: t(`crmFunnel.funnel.tiles.${key}`),
    value,
    hint: hinted ? t(`crmFunnel.funnel.tileHints.${key}`) : undefined,
  });
  return [
    tile('leads', String(totals.leads)),
    tile('open', String(totals.open)),
    tile('won', String(totals.won)),
    tile('lost', String(totals.lost)),
    tile('winRate', percentText(t, totals.win_rate), true),
    tile('conversion', percentText(t, totals.conversion_rate), true),
    tile('expectedWins', String(oneDecimal(totals.expected_wins)), true),
    tile('avgDaysToWin', daysText(t, totals.avg_days_to_win), true),
    tile('stale', String(totals.stale), true),
  ];
};

/** What a tile's number means, on hover and on keyboard focus (WCAG 1.4.13). */
export function TileHint({ text }: Readonly<{ text: string }>) {
  return (
    <Tooltip title={text}>
      <DuncitIconButton size="small" aria-label={text} sx={{ color: 'text.secondary', p: 0.25 }}>
        <InfoOutlinedIcon fontSize="small" aria-hidden />
      </DuncitIconButton>
    </Tooltip>
  );
}

/** The headline numbers above the funnel. */
export default function FunnelKpis({ totals }: Readonly<{ totals: FunnelTotals }>) {
  const { t } = useTranslation();
  return (
    <Box
      component="section"
      aria-label={t('crmFunnel.portal.kpisAria')}
      sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(9, minmax(0, 1fr))' } }}
    >
      {tilesOf(t, totals).map((tile) => (
        <Box key={tile.key} data-testid={`funnel-tile-${tile.key}`} sx={{ display: 'flex', minWidth: 0 }}>
          <LeadStatTile label={tile.label} value={tile.value} hint={tile.hint ? <TileHint text={tile.hint} /> : undefined} />
        </Box>
      ))}
    </Box>
  );
}
