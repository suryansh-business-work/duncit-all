import { useFieldArray, type Control } from 'react-hook-form';
import { Grid, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { MAX_LINES, type ScriptForm } from './script.types';

/** What the voice says, and when each line begins. */
export default function ScriptLines({ control }: Readonly<{ control: Control<ScriptForm> }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="h3">
        {t('simulatorStudio.generation.lines')}
      </Typography>
      {fields.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('simulatorStudio.generation.noLines')}
        </Typography>
      )}
      {fields.map((field, index) => {
        const vars = { number: index + 1 };
        return (
          <Grid key={field.id} container spacing={1} role="group" aria-label={t('simulatorStudio.generation.line', { vars })}>
            <Grid size={{ xs: 4, sm: 2 }}>
              <RhfTextField control={control} name={`lines.${index}.at_s`} type="number" label={t('simulatorStudio.generation.lineAt')} />
            </Grid>
            <Grid size={{ xs: 8, sm: 9 }}>
              <RhfTextField control={control} name={`lines.${index}.text`} label={t('simulatorStudio.generation.lineText')} multiline />
            </Grid>
            <Grid size={{ xs: 12, sm: 1 }}>
              <DuncitIconButton aria-label={t('simulatorStudio.generation.lineRemove', { vars })} onClick={() => remove(index)}>
                <DeleteOutlinedIcon />
              </DuncitIconButton>
            </Grid>
          </Grid>
        );
      })}
      <DuncitButton size="small" startIcon={<AddIcon />} disabled={fields.length >= MAX_LINES} onClick={() => append({ at_s: '', text: '' })} sx={{ alignSelf: 'flex-start' }}>
        {t('simulatorStudio.generation.lineAdd')}
      </DuncitButton>
    </Stack>
  );
}
