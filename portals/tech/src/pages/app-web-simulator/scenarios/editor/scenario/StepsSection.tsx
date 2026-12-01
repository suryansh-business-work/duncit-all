import { useState } from 'react';
import { useFieldArray, useFormState, type Control } from 'react-hook-form';
import { Chip, FormHelperText, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import type { SimulatorScenarioStepInput } from '@duncit/gql-types';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { labelOf } from '../../../shared/labels';
import FormDialog from '../../../studio/FormDialog';
import { STEP_ACTION_KEY } from '../../labels';
import { StepFormBody, describeTarget } from '../step';
import type { ScenarioForm } from './scenario.types';

const MAX_STEPS = 120;

interface RowProps {
  step: SimulatorScenarioStepInput;
  index: number;
  last: boolean;
  onEdit: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}

/** What a step does, in one line: what it acts on, and what it carries. */
const details = (step: SimulatorScenarioStepInput): string =>
  [describeTarget(step.target), step.url, step.value, step.key, step.note].filter(Boolean).join(' · ');

function StepRow({ step, index, last, onEdit, onMove, onRemove }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const vars = { number: index + 1, action: labelOf(STEP_ACTION_KEY, step.action, t) };
  return (
    <ListItem disableGutters divider data-testid={`scenario-step-${index}`}>
      <ListItemText primary={t('simulatorStudio.step.numbered', { vars })} secondary={details(step)} sx={{ minWidth: 0, wordBreak: 'break-word' }} />
      {step.chapter && <Chip size="small" label={step.chapter} />}
      {step.optional && <Chip size="small" variant="outlined" label={t('simulatorStudio.step.optionalChip')} />}
      <Stack direction="row">
        <DuncitIconButton aria-label={t('simulatorStudio.editor.moveUp', { vars })} disabled={index === 0} onClick={() => onMove(index - 1)}>
          <ArrowUpwardIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton aria-label={t('simulatorStudio.editor.moveDown', { vars })} disabled={last} onClick={() => onMove(index + 1)}>
          <ArrowDownwardIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton aria-label={t('simulatorStudio.editor.editStep', { vars })} onClick={onEdit}>
          <EditIcon fontSize="small" />
        </DuncitIconButton>
        <DuncitIconButton aria-label={t('simulatorStudio.editor.removeStep', { vars })} onClick={onRemove}>
          <DeleteOutlinedIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
    </ListItem>
  );
}

/** The steps in the order they run. */
export default function StepsSection({ control }: Readonly<{ control: Control<ScenarioForm> }>) {
  const { t } = useTranslation();
  const { fields: steps, append, update, move, remove } = useFieldArray({ control, name: 'steps', keyName: 'fieldId' });
  const { errors } = useFormState({ control, name: 'steps' });
  // Which step is open: its place, or the place after the last one for a new step.
  const [openAt, setOpenAt] = useState<number | null>(null);
  const place = openAt ?? steps.length;
  const editing = steps[place] ?? null;
  const close = () => setOpenAt(null);
  const put = (step: SimulatorScenarioStepInput) => {
    if (editing) update(place, step);
    else append(step);
    close();
  };

  return (
    <SectionCard
      title={t('simulatorStudio.editor.steps')}
      subtitle={t('simulatorStudio.editor.stepsHint')}
      action={
        <DuncitButton size="small" startIcon={<AddIcon />} disabled={steps.length >= MAX_STEPS} onClick={() => setOpenAt(steps.length)}>
          {t('simulatorStudio.step.add')}
        </DuncitButton>
      }
    >
      {steps.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('simulatorStudio.editor.stepsEmpty')}
        </Typography>
      )}
      {errors.steps && (
        <FormHelperText error role="alert">
          {errors.steps.message}
        </FormHelperText>
      )}
      <List dense aria-label={t('simulatorStudio.editor.steps')}>
        {steps.map((step, index) => (
          <StepRow
            key={step.fieldId}
            step={step}
            index={index}
            last={index === steps.length - 1}
            onEdit={() => setOpenAt(index)}
            onMove={(to) => move(index, to)}
            onRemove={() => remove(index)}
          />
        ))}
      </List>
      {openAt !== null && (
        <FormDialog title={editing ? t('simulatorStudio.step.change') : t('simulatorStudio.step.add')} onClose={close}>
          <StepFormBody step={editing} onSubmit={put} onCancel={close} />
        </FormDialog>
      )}
    </SectionCard>
  );
}
