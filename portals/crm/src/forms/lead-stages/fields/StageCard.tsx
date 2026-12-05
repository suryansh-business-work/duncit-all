import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import StageToneDot from '../../../components/StageToneDot';
import type { LeadStagesFormValues } from '../lead-stages.types';
import StageFieldGrid from './StageFieldGrid';

interface Props {
  index: number;
  count: number;
  /** Leads in each saved stage, by stage id; a stage not saved yet shows no count. */
  leadCounts: ReadonlyMap<string, number>;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
}

/** One stage of the pipeline: its number, name, outcome and leads, the move and remove buttons, then its fields. */
export default function StageCard({ index, count, leadCounts, onMove, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const headingId = useId();
  const { control } = useFormContext<LeadStagesFormValues>();
  const stage = useWatch({ control, name: `stages.${index}` });
  const name = stage.name.trim() || t('crmFunnel.stages.untitled');
  const vars = { vars: { name } };
  const leadCount = stage.id ? leadCounts.get(stage.id) : undefined;

  return (
    <Card variant="outlined" component="section" aria-labelledby={headingId} data-testid={`stage-card-${index}`}>
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5, flexWrap: 'wrap' }}>
          <StageToneDot tone={stage.tone} />
          <Stack sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('crmFunnel.stages.stageNumber', { vars: { number: index + 1 } })}
            </Typography>
            <Typography id={headingId} component="h3" variant="subtitle1" sx={{ fontWeight: 700 }} noWrap>
              {name}
            </Typography>
          </Stack>
          <Chip size="small" variant="outlined" label={t(`crmFunnel.outcome.${stage.outcome}`)} />
          {leadCount !== undefined && <Chip size="small" label={t('crmFunnel.common.leads', { count: leadCount })} data-testid={`stage-${index}-leads`} />}
          <Stack direction="row">
            <DuncitIconButton size="small" aria-label={t('crmFunnel.stages.moveUp', vars)} disabled={index === 0} onClick={() => onMove(index, -1)} data-testid={`stage-${index}-up`}>
              <ArrowUpwardIcon fontSize="small" />
            </DuncitIconButton>
            <DuncitIconButton
              size="small"
              aria-label={t('crmFunnel.stages.moveDown', vars)}
              disabled={index === count - 1}
              onClick={() => onMove(index, 1)}
              data-testid={`stage-${index}-down`}
            >
              <ArrowDownwardIcon fontSize="small" />
            </DuncitIconButton>
            <DuncitIconButton size="small" color="error" aria-label={t('crmFunnel.stages.remove', vars)} onClick={() => onRemove(index)} data-testid={`stage-${index}-remove`}>
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
        </Stack>
        <StageFieldGrid index={index} open={stage.outcome === 'OPEN'} />
      </CardContent>
    </Card>
  );
}
