import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { CareSection, FollowUpSection, HandoffSection, ReplySection, ScheduleSection, VoiceSection } from './dm-automation.sections';
import { automationInput, automationValues, dmAutomationSchema, type DmAutomationFormProps, type DmAutomationValues } from './dm-automation.types';

/**
 * Direct Messages › Automation: how the AI answers chats by itself, and what is
 * kept tidy. What it may know and the checks on what it writes are not
 * settings; they are said above the form. Read-only for anyone who may not
 * change it.
 */
export default function DmAutomationForm({ settings, canEdit, onSubmit }: Readonly<DmAutomationFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => dmAutomationSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<DmAutomationValues>({
    defaultValues: automationValues(settings),
    resolver: zodResolver(schema) as unknown as Resolver<DmAutomationValues>,
    mode: 'onChange',
  });
  const disabled = !canEdit || formState.isSubmitting;
  const section = { control, disabled };
  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(automationInput(values)))} data-testid="dm-automation-form">
      <Stack spacing={2}>
        <Alert severity="info" data-testid="dm-automation-safety">
          {t('marketing.dmAutomation.safety')}
        </Alert>
        {!canEdit && (
          <Alert severity="warning" data-testid="dm-automation-read-only">
            {t('marketing.socialSettings.readOnly')}
          </Alert>
        )}
        <ReplySection {...section} />
        <ScheduleSection {...section} />
        <VoiceSection {...section} />
        <HandoffSection {...section} />
        <FollowUpSection {...section} />
        <CareSection {...section} />
        {canEdit && (
          <Stack direction="row">
            <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={!formState.isDirty} loading={formState.isSubmitting} data-testid="dm-automation-save">
              {t('shell.common.save')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
