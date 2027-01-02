import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Autocomplete, Stack, TextField, Typography } from '@mui/material';
import { OWN_VENUE_LIMITS, newPlaceSessionToken, GOOGLE_MAPS_ATTRIBUTION } from '@duncit/utils';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import { useTranslation } from '../../../../i18n/useTranslation';
import { HOST_VENUE_PLACE_SEARCH, type HostVenuePlaceSuggestion } from './queries';

interface Props {
  locationId: string;
  sessionToken: string;
  /** A suggestion was picked; `typed` is what the host wrote to find it. */
  onPick: (placeId: string, typed: string) => void;
}

/** Google's suggestions for the venue the host is typing, with the attribution
 * Google requires. Only the picked place's id is kept. */
export default function OwnVenuePlaceSearch({ locationId, sessionToken, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const query = useDebouncedValue(text.trim(), 350);
  const { data, loading, error } = useQuery(HOST_VENUE_PLACE_SEARCH, {
    variables: { query, session_token: sessionToken, location_id: locationId || null },
    skip: query.length < OWN_VENUE_LIMITS.searchMin,
  });

  return (
    <Stack spacing={0.5}>
      <Autocomplete<HostVenuePlaceSuggestion>
        data-testid="own-venue-search"
        options={data?.hostVenuePlaceSearch ?? []}
        loading={loading}
        filterOptions={(options) => options}
        getOptionLabel={(option) => option.primary_text}
        isOptionEqualToValue={(option, value) => option.place_id === value.place_id}
        noOptionsText={t('mweb.createPod.ownVenue.noResults')}
        onInputChange={(_, value, reason) => {
          if (reason === 'input') setText(value);
        }}
        onChange={(_, option) => onPick(option?.place_id ?? '', option ? text.trim() : '')}
        renderOption={({ key, ...props }, option) => (
          <li key={option.place_id} {...props}>
            <Stack sx={{ minWidth: 0 }}>
              <Typography variant="body2">{option.primary_text}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {option.secondary_text}
              </Typography>
            </Stack>
          </li>
        )}
        renderInput={(params) => <TextField {...params} label={t('mweb.createPod.ownVenue.search')} />}
      />
      <Typography variant="caption" translate="no" sx={{ color: 'text.secondary', textAlign: 'right' }}>
        {GOOGLE_MAPS_ATTRIBUTION}
      </Typography>
      {error ? (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {t('mweb.createPod.ownVenue.searchUnavailable')}
        </Typography>
      ) : null}
    </Stack>
  );
}
