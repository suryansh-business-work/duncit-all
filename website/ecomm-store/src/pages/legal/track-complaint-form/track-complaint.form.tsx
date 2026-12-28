import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';

import { TRACK_COMPLAINT, type StoreComplaint } from '../../../graphql/legal';
import { useStoreT } from '../../../i18n';
import { ComplaintCard } from '../ComplaintCard';
import { makeTrackComplaintSchema, type TrackComplaintValues } from './track-complaint.types';

/** Follow a complaint without an account. */
export function TrackComplaintForm() {
  const { t } = useStoreT();
  const client = useApolloClient();
  const [found, setFound] = useState<StoreComplaint | null>(null);
  const [error, setError] = useState('');
  const schema = useMemo(() => makeTrackComplaintSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<TrackComplaintValues>({
    resolver: zodResolver(schema),
    defaultValues: { number: '', email: '' },
  });
  const submit = handleSubmit(async ({ number, email }) => {
    setError('');
    setFound(null);
    try {
      const { data } = await client.query({ query: TRACK_COMPLAINT, variables: { grievance_no: number, email }, fetchPolicy: 'network-only' });
      if (data?.storeTrackGrievance) setFound(data.storeTrackGrievance);
      else setError(t('ecommStore.complaint.notFound'));
    } catch (err) {
      setError(parseApiError(err, t('ecommStore.common.loadFailed')));
    }
  });
  return (
    <Stack component="form" spacing={1.5} onSubmit={submit} noValidate>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <RhfTextField control={control} name="number" label={t('ecommStore.complaint.number')} autoComplete="off" required />
        <RhfTextField control={control} name="email" type="email" label={t('ecommStore.contact.email')} autoComplete="email" required />
      </Box>
      <DuncitButton type="submit" variant="outlined" size="large" loading={formState.isSubmitting} sx={{ alignSelf: 'flex-start' }}>
        {t('ecommStore.complaint.find')}
      </DuncitButton>
      <Stack aria-live="polite">
        {error ? <Alert severity="error">{error}</Alert> : null}
        {found ? <ComplaintCard complaint={found} /> : null}
      </Stack>
    </Stack>
  );
}
