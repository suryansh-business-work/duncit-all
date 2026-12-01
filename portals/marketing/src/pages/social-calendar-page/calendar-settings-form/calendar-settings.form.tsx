import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { GoalsSection, HashtagsSection, LabelsSection } from './calendar-settings.sections';
import { calendarSettingsSchema, settingsFormValues, settingsInput, type CalendarSettingsFormProps, type CalendarSettingsFormValues } from './calendar-settings.types';
import QualitySection from './QualitySection';
import TimesSection from './TimesSection';

/**
 * Marketing → Social Calendar → Settings: what makes a post good, when posts
 * go out, the labels and hashtags kept for reuse, and the weekly goals.
 * Read-only for anyone who may not change them.
 */
export default function CalendarSettingsForm({ settings, canEdit, onSubmit }: Readonly<CalendarSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => calendarSettingsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<CalendarSettingsFormValues, unknown, CalendarSettingsFormValues>({
    defaultValues: settingsFormValues(settings),
    resolver: zodResolver(schema) as unknown as Resolver<CalendarSettingsFormValues, unknown, CalendarSettingsFormValues>,
  });
  const disabled = !canEdit || formState.isSubmitting;
  const save = handleSubmit((values) => onSubmit(settingsInput(values)));

  return (
    <form noValidate onSubmit={save} data-testid="calendar-settings-form">
      <Stack spacing={2}>
        {!canEdit && <Alert severity="info">{t('marketing.planner.settingsReadOnly')}</Alert>}
        <QualitySection control={control} disabled={disabled} library={settings.quality_parameter_library} />
        <TimesSection control={control} disabled={disabled} />
        <LabelsSection control={control} disabled={disabled} />
        <HashtagsSection control={control} disabled={disabled} />
        <GoalsSection control={control} disabled={disabled} />
        {canEdit && (
          <Stack direction="row">
            <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={!formState.isDirty} loading={formState.isSubmitting} data-testid="calendar-settings-save">
              {t('marketing.planner.saveSettings')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
