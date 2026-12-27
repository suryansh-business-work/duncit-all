import { useWatch } from 'react-hook-form';
import { Box, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import RhfDateTimeField from '../../../components/form/RhfDateTimeField';
import RhfImageField from '../../../components/form/RhfImageField';
import RhfSelect from '../../../components/form/RhfSelect';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import ViewOnStoreButton from '../../../components/ViewOnStoreButton';
import { TWO_COLUMNS } from '../../../lib/layout';
import { storeLinks } from '../../../lib/store-links';
import { STORE_THEME_KEYS } from '../occasion-themes';
import type { OccasionRow } from '../useOccasionEditor';
import { makeOccasionSchema, toOccasionValues, type OccasionValues } from './occasion.types';

/** One festive window: the look the store wears, its greeting, and when. */
export default function OccasionForm({ initial, busy, onClose, onSubmit }: Readonly<ListFormProps<OccasionRow>>) {
  const { t, form } = useSchemaForm<OccasionValues>(makeOccasionSchema, toOccasionValues(initial));
  const { control, handleSubmit } = form;
  const theme = useWatch({ control, name: 'theme' });
  // A new one has no key yet: the server makes it from the name.
  const save = handleSubmit((values) => onSubmit({ ...values, slug: initial?.slug ?? '', id: initial?.id ?? '' }));
  return (
    <FormDialog formId="occasion-form" title={t(initial ? 'ecommPortal.occasions.editTitle' : 'ecommPortal.occasions.add')} busy={busy} onClose={onClose} onSubmit={save} maxWidth="md">
      <Stack spacing={1} data-testid="occasion-form">
        <RhfTextField control={control} name="label" label={t('shell.common.name')} required />
        <Box sx={TWO_COLUMNS}>
          <RhfDateTimeField control={control} name="starts_at" label={t('ecommPortal.homePage.startsAt')} required />
          <RhfDateTimeField control={control} name="ends_at" label={t('ecommPortal.homePage.endsAt')} required />
          <RhfSelect control={control} name="theme" label={t('ecommPortal.occasions.look')} options={STORE_THEME_KEYS} hint={t('ecommPortal.occasions.lookHint')} />
          <RhfTextField control={control} name="greeting" label={t('ecommPortal.occasions.greeting')} hint={t('ecommPortal.occasions.greetingHint')} />
        </Box>
        <Box>
          <ViewOnStoreButton href={storeLinks.occasion(theme)} label={t('ecommPortal.occasions.preview')} />
        </Box>
        <RhfTextField control={control} name="announcement_text" label={t('ecommPortal.occasions.announcement')} hint={t('ecommPortal.occasions.announcementHint')} />
        <Box sx={TWO_COLUMNS}>
          <RhfImageField control={control} name="logo_url" label={t('ecommPortal.occasions.logo')} hint={t('ecommPortal.occasions.keepsHint')} />
          <RhfImageField control={control} name="favicon_url" label={t('ecommPortal.occasions.favicon')} hint={t('ecommPortal.occasions.keepsHint')} />
          <RhfImageField control={control} name="background_url" label={t('ecommPortal.occasions.background')} hint={t('ecommPortal.occasions.keepsHint')} />
          <RhfTextField control={control} name="background_color" label={t('ecommPortal.occasions.color')} hint={t('ecommPortal.form.color')} />
          <RhfSwitch control={control} name="effects_enabled" label={t('ecommPortal.occasions.effects')} hint={t('ecommPortal.occasions.effectsHint')} />
          <RhfSwitch control={control} name="is_active" label={t('shell.common.active')} hint={t('ecommPortal.form.activeHint')} />
        </Box>
      </Stack>
    </FormDialog>
  );
}
