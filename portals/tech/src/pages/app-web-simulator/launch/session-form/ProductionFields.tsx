import { useFormState, type Control } from 'react-hook-form';
import { Alert, AlertTitle, FormHelperText, Stack } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import type { SessionValues } from './session.types';

/** The live application: a warning nobody can miss, and a switch that says they read it. */
export default function ProductionFields({ control }: Readonly<{ control: Control<SessionValues> }>) {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const { errors } = useFormState({ control, name: 'confirm_production' });
  return (
    <Alert severity="error" variant="outlined" data-testid="simulator-production-warning">
      <AlertTitle>{t('simulator.launch.productionTitle')}</AlertTitle>
      {t('simulator.launch.productionBody')}
      <Stack spacing={1} sx={{ mt: 1 }}>
        <RhfSwitch control={control} name="confirm_production" label={t('simulator.launch.confirmProduction')} />
        {errors.confirm_production && (
          <FormHelperText error role="alert">
            {errors.confirm_production.message}
          </FormHelperText>
        )}
        {can('simulator.production.mutate') && (
          <RhfSwitch control={control} name="allow_changes" label={t('simulator.launch.allowChanges')} hint={t('simulator.launch.allowChangesHint')} />
        )}
      </Stack>
    </Alert>
  );
}
