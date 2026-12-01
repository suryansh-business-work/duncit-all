import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { addressesIn, testEmailSchema, type TestEmailFormProps, type TestEmailValues } from './test-email.types';

/** Who a test goes to. */
export default function TestEmailForm({ defaultTo, busy, errorMessage, onCancel, onSubmit }: Readonly<TestEmailFormProps>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<TestEmailValues>({
    defaultValues: { to: defaultTo.join('\n') },
    resolver: zodResolver(testEmailSchema(t)),
  });

  return (
    <form noValidate onSubmit={handleSubmit(({ to }) => onSubmit(addressesIn(to)))}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={12}>
          <RhfTextField control={control} name="to" required multiline minRows={3} label={t('marketing.campaigns.test.to')} hint={t('marketing.campaigns.test.toHint')} />
        </Grid>
        <FormActionsRow
          busy={busy}
          errorMessage={errorMessage}
          startIcon={<SendIcon />}
          submitLabel={t('marketing.campaigns.test.send')}
          secondaryAction={
            <DuncitButton onClick={onCancel} disabled={busy}>
              {t('shell.common.cancel')}
            </DuncitButton>
          }
        />
      </Grid>
    </form>
  );
}
