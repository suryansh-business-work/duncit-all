import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Controller, type Control } from 'react-hook-form';
import { Autocomplete, TextField } from '@mui/material';
import type { SocialBoostCity } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { SEARCH_DEBOUNCE_MS, parseApiError } from '@duncit/utils';
import { SOCIAL_BOOST_CITIES } from '../../pages/boosts-page/queries';
import type { BoostFormValues } from './boost-post.types';

const cityLabel = (city: SocialBoostCity) => [city.name, city.region].filter(Boolean).join(', ');

/** The cities the ad is shown in, searched in Meta's own list. */
export default function CityField({ control }: Readonly<{ control: Control<BoostFormValues> }>) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const q = useDebouncedValue(typed.trim(), SEARCH_DEBOUNCE_MS);
  const { data, loading, error } = useQuery<{ socialBoostCities: SocialBoostCity[] }>(SOCIAL_BOOST_CITIES, {
    variables: { q },
    skip: q.length < 2,
  });
  return (
    <Controller
      control={control}
      name="cities"
      render={({ field, fieldState }) => (
        <Autocomplete
          multiple
          options={data?.socialBoostCities ?? []}
          value={field.value}
          loading={loading}
          // Meta has already matched them; filtering again would hide a city spelt another way.
          filterOptions={(options) => options}
          getOptionLabel={cityLabel}
          isOptionEqualToValue={(option, value) => option.key === value.key}
          noOptionsText={t('marketing.boosts.citiesNone')}
          onInputChange={(_event, value) => setTyped(value)}
          onChange={(_event, value) => field.onChange(value)}
          onBlur={field.onBlur}
          renderInput={(params) => (
            <TextField
              {...params}
              inputRef={field.ref}
              label={t('marketing.boosts.cities')}
              error={Boolean(fieldState.error || error)}
              helperText={fieldState.error?.message ?? (error ? parseApiError(error) : t('marketing.boosts.citiesHint'))}
            />
          )}
        />
      )}
    />
  );
}
