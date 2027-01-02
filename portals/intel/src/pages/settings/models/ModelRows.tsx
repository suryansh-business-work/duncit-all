import { useFormState, useWatch, type Control } from 'react-hook-form';
import { Alert, Paper, Radio, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { ModelNotice, type ModelView } from '@duncit/shell';
import type { ModelsOutput, ModelsValues } from './models.types';

interface Props {
  control: Control<ModelsValues, unknown, ModelsOutput>;
  /** What the Tech portal knows about each model: price and warnings. */
  details: ReadonlyMap<string, ModelView>;
  setDefault: (index: number) => void;
}

/** One row per model switched on in the Tech portal: its name here, on/off, and the default (the radio). */
export default function ModelRows({ control, details, setDefault }: Readonly<Props>) {
  const { t } = useTranslation();
  const models = useWatch({ control, name: 'models' });
  const { errors } = useFormState({ control, name: 'models' });
  const listError = errors.models?.root?.message;
  return (
    <Stack spacing={1}>
      <Typography variant="caption" color="text.secondary">
        {t('intel.settings.models.rowsHint')}
      </Typography>
      {listError ? <Alert severity="error">{listError}</Alert> : null}
      {models.map((model, i) => {
        const known = details.get(model.id);
        return (
          <Paper key={model.id} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
              <Stack sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {model.id}
                </Typography>
                {known ? <ModelNotice model={known} /> : null}
              </Stack>
              <RhfTextField control={control} name={`models.${i}.label`} label={t('intel.settings.models.label')} size="small" sx={{ maxWidth: { sm: 260 } }} />
              <RhfSwitch control={control} name={`models.${i}.enabled`} label={t('intel.settings.models.enabled')} />
              <Tooltip title={t('intel.settings.models.default')}>
                <Radio checked={model.is_default} onChange={() => setDefault(i)} slotProps={{ input: { 'aria-label': t('intel.settings.models.defaultFor', { vars: { model: model.label } }) } }} />
              </Tooltip>
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}
