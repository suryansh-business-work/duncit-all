import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { DeleteSection, HoldSection, ReplySection, RulesSection, SwitchSection } from './comment-settings.sections';
import { commentSettingsInput, commentSettingsSchema, commentSettingsValues, type CommentSettingsFormProps, type CommentSettingsFormValues } from './comment-settings.types';

/**
 * Direct messages → Comments → Settings: what the automation does with each
 * kind of comment, how it answers and what it keeps to. Read-only for anyone
 * who may not change it; the server checks everything again.
 */
export default function CommentSettingsForm({ settings, accounts, canEdit, onSubmit }: Readonly<CommentSettingsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => commentSettingsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<CommentSettingsFormValues, unknown, CommentSettingsFormValues>({
    defaultValues: commentSettingsValues(settings),
    resolver: zodResolver(schema) as unknown as Resolver<CommentSettingsFormValues, unknown, CommentSettingsFormValues>,
    mode: 'onChange',
  });
  const disabled = !canEdit || formState.isSubmitting;
  const save = handleSubmit((values) => onSubmit(commentSettingsInput(values)));

  return (
    <form noValidate onSubmit={save} data-testid="comment-settings-form">
      <Stack spacing={2}>
        {!canEdit && (
          <Alert severity="warning" data-testid="comment-settings-read-only">
            {t('marketing.comments.readOnly')}
          </Alert>
        )}
        <SwitchSection control={control} disabled={disabled} accounts={accounts} />
        <RulesSection control={control} disabled={disabled} />
        <ReplySection control={control} disabled={disabled} />
        <DeleteSection control={control} disabled={disabled} />
        <HoldSection control={control} disabled={disabled} />
        {canEdit && (
          <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton
              type="submit"
              variant="contained"
              startIcon={<SaveIcon />}
              disabled={!formState.isDirty}
              loading={formState.isSubmitting}
              data-testid="comment-settings-save"
            >
              {t('marketing.comments.save')}
            </DuncitButton>
          </Stack>
        )}
      </Stack>
    </form>
  );
}
