import { useMemo, useState } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Alert, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';

import { CLAIM_OFFER, type StoreClaimedOffer, type StoreOfferPopup } from '../../graphql/offer';
import { useStoreT } from '../../i18n';
import { BLANK_OFFER, makeOfferSchema, type OfferValues } from './offer.types';

function ConsentBox({ control, name, label }: Readonly<{ control: Control<OfferValues>; name: 'whatsapp_ok' | 'email_ok'; label: string }>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <FormControlLabel control={<Checkbox checked={field.value} onChange={(event) => field.onChange(event.target.checked)} />} label={label} />}
    />
  );
}

/** A name, a contact and two empty permission boxes, for the first-order code. The code comes either way. */
export function OfferForm({ offer, onClaimed }: Readonly<{ offer: StoreOfferPopup; onClaimed: (claimed: StoreClaimedOffer) => void }>) {
  const { t } = useStoreT();
  const schema = useMemo(() => makeOfferSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<OfferValues>({ resolver: zodResolver(schema), defaultValues: BLANK_OFFER });
  const [claim] = useMutation(CLAIM_OFFER);
  const [error, setError] = useState('');
  const submit = handleSubmit(async (input) => {
    setError('');
    try {
      const { data } = await claim({ variables: { input } });
      if (data) onClaimed(data.storeClaimOffer);
    } catch (err) {
      setError(parseApiError(err, t('ecommStore.offer.failed')));
    }
  });
  return (
    <Stack component="form" onSubmit={submit} noValidate sx={{ gap: '10px' }}>
      <RhfTextField control={control} name="name" label={t('ecommStore.offer.name')} hint="" autoComplete="name" />
      <RhfTextField control={control} name="contact" label={t('ecommStore.offer.contact')} hint="" />
      <ConsentBox control={control} name="whatsapp_ok" label={offer.whatsapp_text} />
      <ConsentBox control={control} name="email_ok" label={offer.email_text} />
      <Stack aria-live="assertive">{error ? <Alert severity="error">{error}</Alert> : null}</Stack>
      <DuncitButton type="submit" variant="contained" size="large" loading={formState.isSubmitting}>
        {t('ecommStore.offer.getCode')}
      </DuncitButton>
      <Typography color="text.secondary" sx={{ fontSize: '0.9375rem' }}>
        {t('ecommStore.offer.eitherWay')}
      </Typography>
    </Stack>
  );
}
