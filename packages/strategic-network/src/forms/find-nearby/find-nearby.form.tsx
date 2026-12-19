import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Stack, Typography } from '@mui/material';
import RadarIcon from '@mui/icons-material/Radar';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { NEARBY_TYPE_TAB_KEY, NEARBY_TYPES, nearbyInstagramText, type NearbyType } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import type { NearbyCentres, NearbyMap } from '../../types';
import RadiusField from '../RadiusField';
import CentreChoice from './CentreChoice';
import { findNearbyDefaults, makeNearbyMapSchema, type NearbyMapValues } from './find-nearby.types';

interface Props {
  map: NearbyMap;
  centres: NearbyCentres;
  /** Instagram is being read again. */
  reading: boolean;
  onSubmit: (values: NearbyMapValues) => Promise<unknown>;
  /** Reads the record's own Instagram again for addresses. */
  onReadAgain: () => void;
  /** Absent while there is no list to go back to. */
  onCancel?: () => void;
}

const toggled = (types: readonly NearbyType[], type: NearbyType) => NEARBY_TYPES.filter((other) => (other === type ? !types.includes(type) : types.includes(other)));

/** Around which address, how far, and for whom. Nothing is typed in: the addresses are the ones on record. */
export default function FindNearbyForm({ map, centres, reading, onSubmit, onReadAgain, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const { options, instagram } = centres;
  const resolver = useMemo(() => zodResolver(makeNearbyMapSchema(t)), [t]);
  const { control, handleSubmit, formState } = useForm<NearbyMapValues>({ defaultValues: findNearbyDefaults(map, options), resolver });
  const instagramNote = nearbyInstagramText(
    t,
    instagram,
    options.some((option) => option.group === 'INSTAGRAM')
  );

  return (
    <Stack component="form" noValidate onSubmit={handleSubmit((values) => onSubmit(values))} spacing={2} data-testid="find-nearby-form">
      {options.length > 0 ? (
        <Controller
          control={control}
          name="centre_key"
          render={({ field }) => <CentreChoice options={options} value={field.value} onChange={field.onChange} />}
        />
      ) : (
        <Alert severity="warning">{t('strategic.nearby.centre.none')}</Alert>
      )}
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {instagramNote ? (
          <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="nearby-instagram-note">
            {instagramNote}
          </Typography>
        ) : null}
        {instagram.handle ? (
          <DuncitButton size="small" startIcon={<RefreshIcon />} loading={reading} onClick={onReadAgain} data-testid="nearby-instagram-again">
            {t('strategic.nearby.instagram.readAgain')}
          </DuncitButton>
        ) : null}
      </Stack>
      <RadiusField control={control} name="radius_km" label={t('strategic.nearby.radius')} />
      <Controller
        control={control}
        name="types"
        render={({ field, fieldState }) => (
          <FormControl component="fieldset" error={Boolean(fieldState.error)}>
            <FormLabel component="legend">{t('strategic.nearby.look')}</FormLabel>
            <FormGroup row>
              {NEARBY_TYPES.map((type) => (
                <FormControlLabel
                  key={type}
                  control={<Checkbox size="small" checked={field.value.includes(type)} onChange={() => field.onChange(toggled(field.value, type))} />}
                  label={t(NEARBY_TYPE_TAB_KEY[type])}
                />
              ))}
            </FormGroup>
            {fieldState.error ? <FormHelperText>{fieldState.error.message}</FormHelperText> : null}
          </FormControl>
        )}
      />
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton type="submit" variant="contained" startIcon={<RadarIcon />} loading={formState.isSubmitting} disabled={options.length === 0} data-testid="find-nearby">
          {t('strategic.nearby.find')}
        </DuncitButton>
        {onCancel ? <DuncitButton onClick={onCancel}>{t('strategic.cancel')}</DuncitButton> : null}
      </Stack>
    </Stack>
  );
}
