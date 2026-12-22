import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { WarmupSmtpSender } from '../queries';
import { ADD_SMTP_DEFAULTS, makeAddSmtpSchema, type AddSmtpValues } from './add-smtp.types';

interface Props {
  senders: WarmupSmtpSender[];
  busy: boolean;
  onSubmit: (values: AddSmtpValues) => void;
  onCancel: () => void;
}

/** Pick one of the Tech portal's active email senders; it joins the pool as a send-only mailbox. */
export default function AddSmtpForm({ senders, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<AddSmtpValues, unknown, AddSmtpValues>({
    defaultValues: ADD_SMTP_DEFAULTS,
    resolver: zodResolver(makeAddSmtpSchema(t)) as unknown as Resolver<AddSmtpValues, unknown, AddSmtpValues>,
  });
  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit(onSubmit)} sx={{ pt: 1 }}>
      <Controller
        control={control}
        name="provider_id"
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            select
            fullWidth
            label={t('emailWarmup.smtp.sender')}
            error={!!fieldState.error}
            helperText={fieldState.error?.message ?? t('emailWarmup.smtp.senderHint')}
            slotProps={{ htmlInput: { 'data-testid': 'warmup-smtp-sender' } }}
          >
            {senders.map((sender) => (
              <MenuItem key={sender.id} value={sender.id}>
                {`${sender.name} (${sender.from_address})`}
              </MenuItem>
            ))}
          </TextField>
        )}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton variant="text" onClick={onCancel}>
          {t('emailWarmup.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="warmup-smtp-submit">
          {t('emailWarmup.smtp.add')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
