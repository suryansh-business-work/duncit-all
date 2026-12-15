import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { AI_PURPOSE, HOOKS, computedUrl } from '../labels';
import type { AppRow } from '../queries';
import HookField from './HookField';
import { makeAppFormSchema, toAppForm, type AppFormValues } from './app-form.types';

interface Props {
  app: AppRow;
  baseUrl: string;
  saving: boolean;
  /** What the server refused the save with, shown above the fields. */
  serverError: string;
  onSubmit: (values: AppFormValues) => void;
}

const METHODS = [
  { value: 'POST', label: 'POST' },
  { value: 'GET', label: 'GET' },
];

/** Edits one application in Duncit. Vobiz is not changed until it is pushed. */
export default function AppForm({ app, baseUrl, saving, serverError, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeAppFormSchema({ name: t('tech.environment.vobiz.form.nameInvalid'), url: t('tech.environment.vobiz.form.urlInvalid') }), [t]);
  const { control, handleSubmit } = useForm<AppFormValues>({ resolver: zodResolver(schema), defaultValues: toAppForm(app), mode: 'onTouched' });
  const ai = app.purpose === AI_PURPOSE;

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="vobiz-app-form">
      <Stack spacing={2}>
        {serverError ? <Alert severity="error">{serverError}</Alert> : null}
        <RhfTextField control={control} name="name" required label={t('tech.environment.vobiz.form.name')} hint={t('tech.environment.vobiz.form.nameHint')} />
        <RhfSelect control={control} name="method" options={METHODS} label={t('tech.environment.vobiz.form.method')} hint={t('tech.environment.vobiz.form.methodHint')} />
        <RhfSwitch control={control} name="recording_enabled" label={t('tech.environment.vobiz.form.recording')} hint={t('tech.environment.vobiz.form.recordingHint')} />
        {ai ? (
          <>
            <RhfSwitch control={control} name="stream_enabled" label={t('tech.environment.vobiz.form.stream')} hint={t('tech.environment.vobiz.form.streamHint')} />
            <RhfTextField control={control} name="ai_prompt_id" label={t('tech.environment.vobiz.form.aiPrompt')} hint={t('tech.environment.vobiz.form.aiPromptHint')} />
          </>
        ) : null}
        {HOOKS.map((hook) => (
          <HookField key={hook} control={control} hook={hook} computed={computedUrl(baseUrl, app[hook].path)} appName={app.name} />
        ))}
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={saving}>
            {t('shell.common.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
