import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { NAME_MAX, testWhatsappSchema, toContact, type TestWhatsappFormProps, type TestWhatsappValues } from './test-whatsapp.types';

/** Who a test goes to: a name, and a number with its country code in a box of its own. */
export default function TestWhatsappForm({ defaultValues, busy, errorMessage, onCancel, onSubmit }: Readonly<TestWhatsappFormProps>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<TestWhatsappValues>({ defaultValues, resolver: zodResolver(testWhatsappSchema(t)), mode: 'onTouched' });

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(toContact(values)))}>
      <Grid container spacing={2} sx={{ pt: 2 }}>
        <Grid size={12}>
          <RhfTextField
            control={control}
            name="name"
            required
            label={t('shell.common.name')}
            hint={t('marketing.campaigns.whatsapp.test.nameHint')}
            slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="extension" type="tel" required label={t('marketing.campaigns.whatsapp.test.code')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <RhfTextField control={control} name="number" type="tel" required label={t('marketing.campaigns.whatsapp.test.number')} hint={t('marketing.campaigns.whatsapp.test.numberHint')} />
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
