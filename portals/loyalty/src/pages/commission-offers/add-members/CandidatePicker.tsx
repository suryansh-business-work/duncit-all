import { useEffect, useState } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget } from '@duncit/logs';
import { loyaltyLog } from '../../../lib/logger';
import { COMMISSION_OFFER_CANDIDATES, type OfferCandidate, type OfferKind } from '../queries';

/** The shortest term the server answers, and how long keystrokes settle before it is asked. */
const MIN_CHARS = 2;
const DEBOUNCE_MS = 300;

interface Props {
  kind: OfferKind;
  offerId: string;
  value: OfferCandidate[];
  onChange: (next: OfferCandidate[]) => void;
  label: string;
  helperText: string;
}

/** Picks hosts (or venues) to give the offer to, by name. One already on it is shown but not offered again. */
export default function CandidatePicker({ kind, offerId, value, onChange, label, helperText }: Readonly<Props>) {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const [search, { data, loading }] = useLazyQuery<{ commissionOfferCandidates: OfferCandidate[] }>(COMMISSION_OFFER_CANDIDATES, {
    fetchPolicy: 'network-only',
  });
  const trimmed = term.trim();
  const searchable = trimmed.length >= MIN_CHARS;

  useEffect(() => {
    if (!searchable) return undefined;
    const id = globalThis.setTimeout(() => {
      fireAndForget(search({ variables: { kind, term: trimmed, offer_id: offerId } }), loyaltyLog, 'CandidatePicker', 'search');
    }, DEBOUNCE_MS);
    return () => globalThis.clearTimeout(id);
  }, [searchable, trimmed, kind, offerId, search]);

  return (
    <Autocomplete<OfferCandidate, true>
      multiple
      value={value}
      onChange={(_e, next) => onChange(next)}
      onInputChange={(_e, next, reason) => {
        // Picking an option clears the box; that is not a new search.
        if (reason === 'input') setTerm(next);
      }}
      options={searchable ? (data?.commissionOfferCandidates ?? []) : []}
      loading={loading}
      getOptionLabel={(option) => option.name || option.detail}
      getOptionDisabled={(option) => option.already_added}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      // The server already matched on name, email, phone or city; filtering again would hide those.
      filterOptions={(x) => x}
      filterSelectedOptions
      noOptionsText={searchable ? t('loyalty.commissionOffers.noMatch') : t('loyalty.commissionOffers.typeToSearch')}
      renderOption={(props, option) => (
        <Box component="li" {...props} key={option.id}>
          <Box>
            <Typography variant="body2">{option.name || option.detail}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {option.already_added ? t('loyalty.commissionOffers.alreadyAdded') : option.detail}
            </Typography>
          </Box>
        </Box>
      )}
      renderInput={(params) => <TextField {...params} label={label} helperText={helperText} size="small" />}
    />
  );
}
