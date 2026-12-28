import { Controller, type UseFormReturn } from 'react-hook-form';
import { Alert, AlertTitle, Stack, TextField } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import DateField from '../DateField';
import type { RegisterVenueValues } from '../register-venue';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  form: UseFormReturn<RegisterVenueValues>;
  accountEmail: string;
}

export default function OwnerSection({ form, accountEmail }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = form;

  return (
    <Stack spacing={2.5}>
      <Alert severity="info" icon={<EventAvailableIcon />}>
        <AlertTitle sx={{ fontWeight: 800 }}>{t('partners.registerVenuePage.whereSlotRequestsArrive')}</AlertTitle>
        {t('partners.registerVenuePage.hints.slotRequests')}
      </Alert>
      <Controller
        name="owner_name"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t('partners.registerVenuePage.ownerName')}
            required
            autoComplete="name"
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t('partners.registerVenuePage.hints.ownerName')}
          />
        )}
      />
      <Controller
        name="owner_email"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t('partners.registerVenuePage.ownerEmail')}
            type="email"
            required
            autoComplete="email"
            disabled
            data-testid="register-venue-owner-email"
            error={Boolean(fieldState.error)}
            helperText={
              fieldState.error?.message ??
              (accountEmail ? t('partners.registerVenuePage.hints.ownerEmail') : t('partners.registerVenuePage.hints.ownerEmailLoading'))
            }
            slotProps={{
              input: { readOnly: true }
            }}
          />
        )}
      />
      <Controller
        name="owner_phone"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t('partners.registerVenuePage.ownerPhone')}
            required
            type="tel"
            autoComplete="tel"
            data-testid="register-venue-owner-phone"
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t('partners.registerVenuePage.hints.ownerPhone')}
          />
        )}
      />
      <Controller
        name="owner_dob"
        control={control}
        render={({ field, fieldState }) => (
          <DateField
            label={t('partners.registerVenuePage.ownerDob')}
            required
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t('partners.registerVenuePage.hints.ownerDob')}
            maxDate={new Date()}
          />
        )}
      />
      <Controller
        name="owner_address"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            label={t('partners.registerVenuePage.ownerAddress')}
            required
            autoComplete="street-address"
            multiline
            minRows={2}
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message ?? t('partners.registerVenuePage.hints.ownerAddress')}
          />
        )}
      />
    </Stack>
  );
}
