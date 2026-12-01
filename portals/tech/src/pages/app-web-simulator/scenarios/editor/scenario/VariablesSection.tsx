import { useFieldArray, type Control } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { ScenarioForm } from './scenario.types';

const MAX_VARIABLES = 30;

interface RowProps {
  control: Control<ScenarioForm>;
  index: number;
  onRemove: () => void;
}

function VariableRow({ control, index, onRemove }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const row = { number: index + 1 };
  return (
    <Grid container spacing={1} role="group" aria-label={t('simulatorStudio.editor.variableRow', { vars: row })}>
      <Grid size={{ xs: 12, md: 3 }}>
        <RhfTextField control={control} name={`variables.${index}.key`} label={t('simulatorStudio.editor.variableKey')} hint={t('simulatorStudio.editor.variableKeyHint')} />
      </Grid>
      <Grid size={{ xs: 12, md: 4 }}>
        <RhfTextField control={control} name={`variables.${index}.label`} label={t('simulatorStudio.editor.variableLabel')} />
      </Grid>
      <Grid size={{ xs: 10, md: 4 }}>
        <RhfTextField control={control} name={`variables.${index}.value`} label={t('simulatorStudio.editor.variableValue')} />
      </Grid>
      <Grid size={{ xs: 2, md: 1 }}>
        <DuncitIconButton aria-label={t('simulatorStudio.editor.variableRemove', { vars: row })} onClick={onRemove}>
          <DeleteOutlinedIcon />
        </DuncitIconButton>
      </Grid>
    </Grid>
  );
}

/** Values a run may change: an address, a name, a search. Never a password; those are in the vault. */
export default function VariablesSection({ control }: Readonly<{ control: Control<ScenarioForm> }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'variables', keyName: 'fieldId' });
  return (
    <SectionCard
      title={t('simulatorStudio.editor.variables')}
      subtitle={t('simulatorStudio.editor.variablesHint')}
      action={
        <DuncitButton size="small" startIcon={<AddIcon />} disabled={fields.length >= MAX_VARIABLES} onClick={() => append({ key: '', value: '', label: '' })}>
          {t('simulatorStudio.editor.variableAdd')}
        </DuncitButton>
      }
    >
      <Stack spacing={1}>
        {fields.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('simulatorStudio.editor.variablesEmpty')}
          </Typography>
        )}
        {fields.map((field, index) => (
          <VariableRow key={field.fieldId} control={control} index={index} onRemove={() => remove(index)} />
        ))}
      </Stack>
    </SectionCard>
  );
}
