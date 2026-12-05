import { Alert, Box, Card, CardContent, Stack } from '@mui/material';
import type { CrmLeadFunnelInput } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';
import type { LeadFunnel } from '../../api/leadStages.gql';
import FunnelChart from './FunnelChart';
import FunnelInsightsCard from './FunnelInsightsCard';
import FunnelKpis from './FunnelKpis';
import FunnelStageTable from './FunnelStageTable';
import { FunnelByTypeCard, FunnelLostCard } from './FunnelSideCards';

interface Props {
  funnel: LeadFunnel;
  input: CrmLeadFunnelInput;
  /** The All lead types tab, which adds the per-type summary. */
  allTypes: boolean;
}

const TWO_COLUMNS = { xs: '1fr', lg: 'minmax(0, 2fr) minmax(0, 1fr)' };

/** A funnel with leads in it: notices, headline numbers, the funnel and AI beside it, then the detail. */
export default function FunnelContent({ funnel, input, allTypes }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      {funnel.truncated && (
        <Alert severity="info" data-testid="funnel-truncated">
          {t('crmFunnel.portal.truncated')}
        </Alert>
      )}
      {funnel.totals.unstaged > 0 && (
        <Alert severity="warning" data-testid="funnel-unstaged">
          {t('crmFunnel.funnel.unstaged', { count: funnel.totals.unstaged })}
        </Alert>
      )}
      <FunnelKpis totals={funnel.totals} />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: TWO_COLUMNS, alignItems: 'start' }}>
        <Card variant="outlined">
          <CardContent>
            <FunnelChart stages={funnel.stages} bottleneck={funnel.bottleneck} />
          </CardContent>
        </Card>
        <FunnelInsightsCard key={JSON.stringify(input)} input={input} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: allTypes ? { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } : '1fr' }}>
        <FunnelLostCard lost={funnel.lost} />
        {allTypes && <FunnelByTypeCard rows={funnel.by_type} />}
      </Box>
      <FunnelStageTable stages={funnel.stages} />
    </Stack>
  );
}
