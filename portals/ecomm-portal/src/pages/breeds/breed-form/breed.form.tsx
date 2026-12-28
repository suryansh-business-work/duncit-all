import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import RhfImageField from '../../../components/form/RhfImageField';
import RhfSelect from '../../../components/form/RhfSelect';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import type { ImageFit } from '../../../lib/image-fit';
import type { NamedBreed, StoreBreed } from '../../../queries/breeds';
import { BREED_PET_KEYS, makeBreedSchema, toBreedValues, type BreedValues } from './breed.types';

/** The store shows the photo in a circle, so it is made square. */
const BREED_FIT: ImageFit = { width: 480, height: 480, mode: 'cover' };

interface BreedFormProps extends ListFormProps<StoreBreed> {
  /** A name shoppers typed, for a new breed to start from. */
  start?: NamedBreed | null;
}

/** Add or edit a breed. */
export default function BreedForm({ initial, start, busy, onClose, onSubmit }: Readonly<BreedFormProps>) {
  const { t, form } = useSchemaForm<BreedValues>(makeBreedSchema, toBreedValues(initial, start));
  const { control, handleSubmit } = form;
  return (
    <FormDialog
      formId="breed-form"
      title={initial ? t('ecommPortal.breeds.editTitle') : t('ecommPortal.breeds.newTitle')}
      busy={busy}
      onClose={onClose}
      onSubmit={handleSubmit(onSubmit)}
    >
      <Stack spacing={1} data-testid="breed-form">
        <RhfTextField control={control} name="name" label={t('shell.common.name')} required />
        <RhfSelect control={control} name="pet" label={t('ecommPortal.breeds.pet')} options={BREED_PET_KEYS} />
        <RhfImageField control={control} name="image_url" label={t('ecommPortal.breeds.photo')} hint={t('ecommPortal.breeds.photoHint')} fit={BREED_FIT} required />
        <RhfSwitch control={control} name="is_active" label={t('shell.common.active')} hint={t('ecommPortal.breeds.activeHint')} />
      </Stack>
    </FormDialog>
  );
}
