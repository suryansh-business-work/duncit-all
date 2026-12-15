import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, type RhfSelectOption } from '@duncit/forms';
import { makeAttachSchema, type AttachValues } from './attach-number.types';

interface Props {
  number: string;
  options: RhfSelectOption[];
  saving: boolean;
  serverError: string;
  onCancel: () => void;
  onSubmit: (values: AttachValues) => void;
}

/** Pick the pushed application the number answers with; the warning says what changes. */
export default function AttachNumberForm({ number, options, saving, serverError, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeAttachSchema(t('tech.environment.vobiz.numbers.appRequired')), [t]);
  const { control, handleSubmit } = useForm<AttachValues>({ resolver: zodResolver(schema), defaultValues: { app_id: '' } });
  const empty = options.length === 0;

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="vobiz-attach-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        {empty ? <Alert severity="info">{t('tech.environment.vobiz.numbers.noPushed')}</Alert> : null}
        <RhfSelect control={control} name="app_id" options={options} required disabled={empty} label={t('tech.environment.vobiz.numbers.app')} />
        <Alert severity="warning">{t('tech.environment.vobiz.numbers.attachWarning', { vars: { number } })}</Alert>
        {serverError ? <Alert severity="error">{serverError}</Alert> : null}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel} disabled={saving}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" color="warning" disabled={empty} loading={saving}>
            {t('tech.environment.vobiz.numbers.attachConfirm')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
