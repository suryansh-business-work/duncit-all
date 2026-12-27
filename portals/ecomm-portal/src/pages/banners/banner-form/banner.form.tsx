import { useCallback } from 'react';
import { Box, Divider, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import RhfDateTimeField from '../../../components/form/RhfDateTimeField';
import RhfMultiSelect from '../../../components/form/RhfMultiSelect';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import { TWO_COLUMNS } from '../../../lib/layout';
import type { StoreBanner, StoreBannerKind } from '../../../queries/banners';
import { useLinkOptions } from '../../home-page/home-section-form/useLinkOptions';
import PageBannerFields from './PageBannerFields';
import StripFields from './StripFields';
import { makeBannerSchema, toBannerValues, type BannerValues } from './banner.types';

interface BannerFormProps extends ListFormProps<StoreBanner> {
  kind: StoreBannerKind;
}

/** Add or edit a strip or a page banner: what it says, the pages it shows on, and when. */
export default function BannerForm({ initial, busy, onClose, onSubmit, kind }: Readonly<BannerFormProps>) {
  const { t, form } = useSchemaForm<BannerValues>(makeBannerSchema, toBannerValues(initial, kind));
  const { control, handleSubmit } = form;
  const linkOptions = useLinkOptions();
  const pageOptions = linkOptions.map(({ path, label }) => ({ value: path, label }));
  const save = useCallback((values: BannerValues) => onSubmit({ ...values, starts_at: values.starts_at || null, ends_at: values.ends_at || null }), [onSubmit]);
  const strip = kind === 'STRIP';
  const Fields = strip ? StripFields : PageBannerFields;
  const newTitle = strip ? 'ecommPortal.banners.addStrip' : 'ecommPortal.banners.addPage';
  return (
    <FormDialog formId="banner-form" title={t(initial ? 'ecommPortal.banners.editTitle' : newTitle)} busy={busy} onClose={onClose} onSubmit={handleSubmit(save)} maxWidth="md">
      <Stack spacing={1} data-testid="banner-form">
        <RhfTextField control={control} name="name" label={t('shell.common.name')} hint={t('ecommPortal.banners.nameHint')} required />
        <Fields control={control} linkOptions={linkOptions} />
        <Divider />
        <RhfMultiSelect control={control} name="pages" label={t('ecommPortal.banners.pages')} options={pageOptions} hint={t('ecommPortal.banners.pagesHint')} freeSolo />
        <Box sx={TWO_COLUMNS}>
          <RhfDateTimeField control={control} name="starts_at" label={t('ecommPortal.homePage.startsAt')} hint={t('ecommPortal.homePage.blankNow')} />
          <RhfDateTimeField control={control} name="ends_at" label={t('ecommPortal.homePage.endsAt')} hint={t('ecommPortal.homePage.blankForever')} />
          <RhfSwitch control={control} name="is_active" label={t('shell.common.active')} hint={t('ecommPortal.form.activeHint')} />
          <RhfSwitch control={control} name="dismissible" label={t('ecommPortal.banners.dismissible')} hint={t('ecommPortal.banners.dismissibleHint')} />
        </Box>
      </Stack>
    </FormDialog>
  );
}
