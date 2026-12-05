import { Box } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { crmLeadsDashTileText, crmLeadsDashTiles } from '@duncit/utils';
import type { LeadsDashboard } from '../../api/leadsDashboard.gql';
import LeadStatTile from '../../components/LeadStatTile';
import { TileHint } from '../leads-funnel/FunnelKpis';

/** The headline numbers, grand total first, in the order the CRM app shows them too. */
export default function DashboardTiles({ dashboard }: Readonly<{ dashboard: LeadsDashboard }>) {
  const { t } = useTranslation();
  return (
    <Box
      component="section"
      aria-label={t('crmLeadsDash.title')}
      sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))', lg: 'repeat(7, minmax(0, 1fr))' } }}
    >
      {crmLeadsDashTiles(dashboard).map((tile) => (
        <Box key={tile.key} data-testid={`dash-tile-${tile.key}`} sx={{ display: 'flex', minWidth: 0 }}>
          <LeadStatTile
            label={t(tile.labelKey)}
            value={crmLeadsDashTileText(tile, t)}
            hint={tile.key === 'grandTotal' ? <TileHint text={t('crmLeadsDash.tile.grandTotalHint')} /> : undefined}
          />
        </Box>
      ))}
    </Box>
  );
}
