import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { crmFunnelPhaseGroups, crmFunnelWidths, type CrmFunnelPhaseGroup } from '@duncit/utils';
import type { FunnelStage } from '../../api/leadStages.gql';
import FunnelStep from './FunnelStep';

/** How much narrower the last step's bottom edge is than its top. */
const LAST_TAPER = 6;

/** A "[" (Marketing, left) or "]" (Sales, right) beside the steps of one funnel half. */
function PhaseBracket({ group }: Readonly<{ group: CrmFunnelPhaseGroup }>) {
  const { t } = useTranslation();
  const left = group.phase === 'MARKETING';
  const edge = left ? { borderLeft: 1, mr: 1 } : { borderRight: 1, ml: 1 };
  return (
    <Box
      data-testid={`funnel-phase-${group.phase}-${group.from}`}
      sx={{
        gridColumn: left ? 1 : 3,
        gridRow: `${group.from + 1} / ${group.to + 2}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderTop: 1,
        borderBottom: 1,
        borderColor: 'text.secondary',
        my: 1,
        ...edge,
      }}
    >
      <Typography
        variant="caption"
        sx={{ writingMode: 'vertical-rl', transform: left ? 'rotate(180deg)' : 'none', color: 'text.secondary', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}
      >
        {t(`crmFunnel.phase.${group.phase}`)}
      </Typography>
    </Box>
  );
}

interface Props {
  stages: readonly FunnelStage[];
  bottleneck?: string | null;
}

/**
 * The CRM Leads Funnel: one step per stage, each as wide as the share of leads
 * that reached it (never wider than the step above), with the conversion from
 * the step before between them and the Marketing / Sales halves bracketed.
 * A list (ARIA roles on divs: the list is `display: contents` so its steps sit in the
 * same grid as the brackets, and an explicit role keeps it a list where a browser
 * would drop the implied one), so a screen reader hears the stages in order.
 */
export default function FunnelChart({ stages, bottleneck }: Readonly<Props>) {
  const { t } = useTranslation();
  const widths = useMemo(() => crmFunnelWidths(stages), [stages]);
  const groups = useMemo(() => crmFunnelPhaseGroups(stages), [stages]);

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: (theme) => `${theme.spacing(5)} minmax(0, 1fr) ${theme.spacing(5)}`, alignItems: 'stretch' }} data-testid="funnel-chart">
      <Box
        component="div"
        role="list"
        aria-label={t('crmFunnel.funnel.chartAria', { vars: { count: stages.length } })}
        sx={{ display: 'contents', listStyle: 'none', m: 0, p: 0 }}
      >
        {stages.map((stage, index) => (
          <FunnelStep
            key={stage.name}
            stage={stage}
            index={index}
            width={widths[index]}
            bottomWidth={widths[index + 1] ?? Math.max(widths[index] - LAST_TAPER, 0)}
            isBottleneck={Boolean(bottleneck) && stage.name === bottleneck}
          />
        ))}
      </Box>
      {groups.map((group) => (
        <PhaseBracket key={`${group.phase}-${group.from}`} group={group} />
      ))}
    </Box>
  );
}
