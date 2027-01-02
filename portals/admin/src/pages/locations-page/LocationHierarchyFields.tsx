import { useEffect, useState } from 'react';
import { Autocomplete, Stack, TextField } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import {
  COUNTRY_OPTIONS,
  findCountry,
  findState,
  getStatesForCountry,
  loadCitiesForState,
  type GeoCity,
  type GeoCountry,
  type GeoState,
} from '../../utils/geo';
import type { LocForm } from './types';
import { useTranslation } from '@duncit/shell';

interface Props {
  form: LocForm;
  setForm: React.Dispatch<React.SetStateAction<LocForm>>;
}

const label = (option: string | { name: string }) =>
  typeof option === 'string' ? option : option.name;

export default function LocationHierarchyFields({ form, setForm }: Readonly<Props>) {
  const { t } = useTranslation();
  const country = findCountry(form.country_code) ?? null;
  const states = getStatesForCountry(form.country_code);
  const state = findState(form.country_code, form.state_code, form.state) ?? form.state;
  const [cities, setCities] = useState<GeoCity[]>([]);

  // Load the selected state's cities on demand (the dataset is a lazy chunk).
  useEffect(() => {
    let active = true;
    fireAndForget(
      loadCitiesForState(form.country_code, form.state_code).then((next) => {
        if (active) setCities(next);
      }),
      logs.portal.admin,
      'LocationHierarchyFields',
      'loadCities'
    );
    return () => {
      active = false;
    };
  }, [form.country_code, form.state_code]);

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <Autocomplete<GeoCountry>
          options={COUNTRY_OPTIONS}
          value={country}
          autoHighlight
          getOptionLabel={(option) => `${option.flag}  ${option.name}`}
          isOptionEqualToValue={(a, b) => a.isoCode === b.isoCode}
          onChange={(_, value) =>
            setForm((prev) => ({
              ...prev,
              country: value?.name ?? '',
              country_code: value?.isoCode ?? '',
              state: '',
              state_code: '',
              city: '',
              location_name: '',
            }))
          }
          renderInput={(params) => <TextField {...params} label={t('admin.locations.country')} helperText={t('admin.locations.countryHint')} required data-testid="location-form-country" />}
          fullWidth
        />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <Autocomplete<GeoState | string, false, false, true>
          freeSolo
          options={states}
          value={state}
          getOptionLabel={label}
          onChange={(_, value) => {
            // Typed text is stored by onInputChange as it is typed, so only a picked
            // option or a clear reaches here.
            const name = value ? label(value) : '';
            setForm((prev) => ({
              ...prev,
              state: name,
              state_code: states.find((option) => option.name === name)?.isoCode ?? '',
              city: '',
              location_name: '',
            }));
          }}
          onInputChange={(_, value, reason) => {
            if (reason !== 'reset') setForm((prev) => ({ ...prev, state: value, state_code: '', city: '' }));
          }}
          renderInput={(params) => <TextField {...params} label={t('admin.locations.state')} helperText={t('admin.locations.stateHint')} required data-testid="location-form-state" />}
          fullWidth
        />
        <Autocomplete<GeoCity | string, false, false, true>
          freeSolo
          options={cities}
          value={form.city}
          getOptionLabel={label}
          onChange={(_, value) => {
            const nextCity = value ? label(value) : '';
            setForm((prev) => ({ ...prev, city: nextCity, location_name: nextCity }));
          }}
          onInputChange={(_, value, reason) => {
            if (reason !== 'reset') setForm((prev) => ({ ...prev, city: value, location_name: value }));
          }}
          renderInput={(params) => <TextField {...params} label={t('admin.locations.city')} helperText={t('admin.locations.cityHint')} required data-testid="location-form-city" />}
          fullWidth
        />
      </Stack>
    </Stack>
  );
}