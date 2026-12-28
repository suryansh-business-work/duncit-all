import { useId, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Dialog, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';

import { NAME_BREED, type StoreBreed, type StoreBreedPet } from '../../../graphql/breeds';
import { useStoreT } from '../../../i18n';
import { useBreedVotes } from '../useBreedVotes';
import { makeNameBreedSchema, type NameBreedValues } from './name-breed.types';

interface NameBreedDialogProps {
  pet: StoreBreedPet;
  /** What was typed in the search box, to start from. */
  typed: string;
  onClose: () => void;
  /** The name as it was kept, and the breed it matched on the list, if any. */
  onNamed: (name: string, breed: StoreBreed | null) => void;
}

/** "Other": the shopper types their breed's name. */
export function NameBreedDialog({ pet, typed, onClose, onNamed }: Readonly<NameBreedDialogProps>) {
  const { t } = useStoreT();
  const titleId = useId();
  const { remember } = useBreedVotes();
  const schema = useMemo(() => makeNameBreedSchema(t), [t]);
  const { control, handleSubmit, formState, setError } = useForm<NameBreedValues>({ resolver: zodResolver(schema), defaultValues: { name: typed } });
  const [send] = useMutation(NAME_BREED, {
    update: (cache, { data }) => {
      if (data?.storeNameBreed.breed) remember(cache, data.storeNameBreed.breed.id, true);
    },
  });
  const submit = handleSubmit(async ({ name }) => {
    try {
      const { data } = await send({ variables: { name, pet } });
      if (data) onNamed(data.storeNameBreed.name, data.storeNameBreed.breed);
    } catch (error) {
      setError('name', { message: parseApiError(error, t('ecommStore.breeds.failed')) });
    }
  });
  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="xs">
      <Stack component="form" onSubmit={submit} noValidate sx={{ p: { xs: '24px', md: '32px' }, gap: '14px' }}>
        <Typography id={titleId} variant="h3" component="h2">
          {t('ecommStore.breeds.otherTitle')}
        </Typography>
        <Typography color="text.secondary">{t('ecommStore.breeds.otherIntro')}</Typography>
        <RhfTextField control={control} name="name" label={t('ecommStore.breeds.otherName')} hint={t('ecommStore.breeds.otherNameHint')} />
        <DuncitButton type="submit" variant="contained" size="large" loading={formState.isSubmitting}>
          {t('ecommStore.breeds.otherSend')}
        </DuncitButton>
        <DuncitButton onClick={onClose}>{t('ecommStore.breeds.otherCancel')}</DuncitButton>
      </Stack>
    </Dialog>
  );
}
