import { useFieldArray, useFormContext } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CRM_STAGE_LIMITS, crmBlankStage, crmInsertOpenStage, crmMoveStage } from '@duncit/utils';
import type { LeadStagesFormValues } from '../lead-stages.types';
import StageCard from './StageCard';

interface Props {
  /** Leads in each saved stage, by stage id. */
  leadCounts: ReadonlyMap<string, number>;
  /** Problems with the list as a whole (no open stage, two Won stages, …), shown above it. */
  listIssues: readonly string[];
}

/**
 * The editable pipeline. A new open stage goes after the last open one, so Won
 * and Lost stay at the end; a new lost stage goes last. Moving uses the field
 * array's own move so each card keeps its identity and keyboard focus stays on
 * the button that moved it.
 */
export default function StageList({ leadCounts, listIssues }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, getValues } = useFormContext<LeadStagesFormValues>();
  const { fields, insert, append, remove, move } = useFieldArray({ control, name: 'stages' });
  const full = fields.length >= CRM_STAGE_LIMITS.maxStages;

  const addOpen = () => {
    const stage = crmBlankStage('OPEN');
    insert(crmInsertOpenStage(getValues('stages'), stage).indexOf(stage), stage);
  };
  const moveStage = (index: number, direction: -1 | 1) => {
    const order = crmMoveStage(
      fields.map((field) => field.id),
      index,
      direction,
    );
    const to = order.indexOf(fields[index].id);
    if (to !== index) move(index, to);
  };

  return (
    <Stack spacing={1.5}>
      {listIssues.length > 0 && (
        <Alert severity="error" data-testid="stages-list-issues">
          {listIssues.map((issue) => (
            <div key={issue}>{issue}</div>
          ))}
        </Alert>
      )}
      {fields.map((field, index) => (
        <StageCard
          key={field.id}
          index={index}
          count={fields.length}
          leadCounts={leadCounts}
          onMove={moveStage}
          onRemove={remove}
        />
      ))}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
        <DuncitButton variant="outlined" startIcon={<AddIcon />} onClick={addOpen} disabled={full} data-testid="stages-add">
          {t('crmFunnel.stages.add')}
        </DuncitButton>
        <DuncitButton variant="outlined" color="error" startIcon={<BlockIcon />} onClick={() => append(crmBlankStage('LOST'))} disabled={full} data-testid="stages-add-lost">
          {t('crmFunnel.stages.addLost')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
