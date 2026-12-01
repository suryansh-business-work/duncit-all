import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { NAME_MAX } from '../../wizard/schema';
import { saveAudienceSchema, type SaveAudienceFormProps, type SaveAudienceValues } from './save-audience.types';

/** What the new list is called. */
export default function SaveAudienceForm({ defaultName, busy, errorMessage, onCancel, onSubmit }: Readonly<SaveAudienceFormProps>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<SaveAudienceValues>({
    defaultValues: { name: defaultName.slice(0, NAME_MAX) },
    resolver: zodResolver(saveAudienceSchema(t)),
  });

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)}>
      <Grid container spacing={2} sx={{ pt: 1 }}>
        <Grid size={12}>
          <RhfTextField control={control} name="name" required label={t('marketing.campaigns.saveAudience.name')} slotProps={{ htmlInput: { maxLength: NAME_MAX } }} />
        </Grid>
        <FormActionsRow
          busy={busy}
          errorMessage={errorMessage}
          submitLabel={t('marketing.campaigns.saveAudience.action')}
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
