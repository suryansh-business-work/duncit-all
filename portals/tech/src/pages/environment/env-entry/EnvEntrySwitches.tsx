import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfSwitch } from '@duncit/forms';
import type { EnvEntryFormValues } from './env-entry.types';

/** Whether this entry is the category's default, and whether it is used at all. */
export default function EnvEntrySwitches({ control }: Readonly<{ control: Control<EnvEntryFormValues> }>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
      <RhfSwitch control={control} name="is_default" label={t('tech.environment.default')} hint={t('tech.environment.defaultHint')} />
      <RhfSwitch control={control} name="is_active" label={t('tech.environment.active')} hint={t('tech.environment.activeHint')} />
    </Stack>
  );
}
