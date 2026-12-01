import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialFollowerSettings } from '../../queries';
import { BulkSection, LimitsSection, ReadingSection } from './follower-settings.sections';
import { followerSettingsSchema, settingsInput, settingsValues, type FollowerSettingsFormProps } from './follower-settings.types';

/** Followers › Settings. Read-only for anyone who may not change them. */
export default function FollowerSettingsForm({ settings, canEdit, onSubmit }: Readonly<FollowerSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => followerSettingsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<SocialFollowerSettings>({
    defaultValues: settingsValues(settings),
    resolver: zodResolver(schema) as unknown as Resolver<SocialFollowerSettings>,
    mode: 'onChange',
  });
  const section = { control, disabled: !canEdit || formState.isSubmitting };
  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(settingsInput(values)))} data-testid="follower-settings-form">
      <Stack spacing={2}>
        {!canEdit && (
          <Alert severity="warning" data-testid="follower-settings-read-only">
            {t('marketing.socialSettings.readOnly')}
          </Alert>
        )}
        <ReadingSection {...section} />
        <BulkSection {...section} />
        <LimitsSection {...section} />
        {canEdit && (
          <Stack direction="row">
            <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={!formState.isDirty} loading={formState.isSubmitting} data-testid="follower-settings-save">
              {t('shell.common.save')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
