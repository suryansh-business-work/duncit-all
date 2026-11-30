import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { blankLocation, locationInput, locationSchema, type LocationFormProps, type LocationValues } from './location.types';

/** A place to send: typed, or this device's own position. */
export default function LocationForm({ onSubmit, onCancel }: Readonly<LocationFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => locationSchema(t), [t]);
  const { control, handleSubmit, setValue } = useForm<LocationValues>({ defaultValues: blankLocation(), resolver: zodResolver(schema) });
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);

  const fill = ({ coords }: GeolocationPosition) => {
    setValue('latitude', String(coords.latitude), { shouldValidate: true });
    setValue('longitude', String(coords.longitude), { shouldValidate: true });
    setLocating(false);
  };
  const locate = () => {
    setDenied(false);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(fill, () => {
      setLocating(false);
      setDenied(true);
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        // The dialog is drawn over the composer's form: its submit must not be the message's.
        event.stopPropagation();
        return handleSubmit((values) => onSubmit(locationInput(values)))(event);
      }}
      data-testid="chat-location-form"
    >
      <Stack spacing={1} sx={{ pt: 1 }}>
        {denied && <Alert severity="warning">{t('marketing.chats.locationDenied')}</Alert>}
        <DuncitButton variant="outlined" startIcon={<MyLocationIcon />} onClick={locate} loading={locating} data-testid="chat-locate">
          {t('marketing.chats.useMyLocation')}
        </DuncitButton>
        <RhfTextField control={control} name="latitude" label={t('marketing.chats.latitude')} required />
        <RhfTextField control={control} name="longitude" label={t('marketing.chats.longitude')} required />
        <RhfTextField control={control} name="label" label={t('marketing.chats.placeName')} hint={t('marketing.chats.placeNameHint')} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" data-testid="chat-location-add">
            {t('marketing.chats.addLocation')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
