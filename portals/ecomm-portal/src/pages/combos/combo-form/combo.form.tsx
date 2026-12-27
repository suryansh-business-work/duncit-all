import { useWatch } from 'react-hook-form';
import { Box, Divider, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import RhfDateTimeField from '../../../components/form/RhfDateTimeField';
import RhfImageField from '../../../components/form/RhfImageField';
import RhfNumberField from '../../../components/form/RhfNumberField';
import RhfSelect from '../../../components/form/RhfSelect';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import type { ImageFit } from '../../../lib/image-fit';
import { TWO_COLUMNS } from '../../../lib/layout';
import type { StoreCombo } from '../../../queries/combos';
import ComboItems from './ComboItems';
import { makeComboSchema, toComboInput, toComboValues, type ComboValues } from './combo.types';

const OFFER_KEYS = { PERCENT: 'ecommPortal.combos.offerPercent', FIXED_PRICE: 'ecommPortal.combos.offerFixed' };
const COMBO_FIT: ImageFit = { width: 1200, height: 900, mode: 'contain' };

/** Create or edit a combo: its products, what it takes off, and when it runs. */
export default function ComboForm({ initial, busy, onClose, onSubmit }: Readonly<ListFormProps<StoreCombo>>) {
  const { t, form } = useSchemaForm<ComboValues>(makeComboSchema, toComboValues(initial));
  const { control, handleSubmit } = form;
  const percent = useWatch({ control, name: 'offer_type' }) === 'PERCENT';
  return (
    <FormDialog
      formId="combo-form"
      title={initial ? t('ecommPortal.combos.editTitle') : t('ecommPortal.combos.newTitle')}
      busy={busy}
      onClose={onClose}
      onSubmit={handleSubmit((values) => onSubmit(toComboInput(values)))}
      maxWidth="md"
    >
      <Stack spacing={1} data-testid="combo-form">
        <Box sx={TWO_COLUMNS}>
          <RhfTextField control={control} name="name" label={t('shell.common.name')} required />
          <RhfTextField control={control} name="slug" label={t('ecommPortal.form.slug')} hint={t('ecommPortal.form.slugHint')} />
        </Box>
        <RhfTextField control={control} name="description" label={t('shell.common.description')} multiline minRows={2} />
        <ComboItems control={control} />
        <Divider />
        <Box sx={TWO_COLUMNS}>
          <RhfSelect control={control} name="offer_type" label={t('ecommPortal.combos.offer')} options={OFFER_KEYS} />
          <RhfNumberField
            control={control}
            name="offer_value"
            label={percent ? t('ecommPortal.coupons.discount') : t('ecommPortal.combos.setPrice')}
            unit={percent ? '%' : undefined}
            hint={percent ? undefined : t('ecommPortal.combos.setPriceHint')}
            required
          />
          <RhfDateTimeField control={control} name="starts_at" label={t('ecommPortal.homePage.startsAt')} hint={t('ecommPortal.homePage.blankNow')} />
          <RhfDateTimeField control={control} name="ends_at" label={t('ecommPortal.homePage.endsAt')} hint={t('ecommPortal.homePage.blankForever')} />
        </Box>
        <RhfSwitch control={control} name="allow_coupon" label={t('ecommPortal.combos.allowCoupon')} hint={t('ecommPortal.combos.allowCouponHint')} />
        <RhfSwitch control={control} name="is_active" label={t('shell.common.active')} hint={t('ecommPortal.combos.activeHint')} />
        <RhfImageField control={control} name="image_url" label={t('ecommPortal.combos.photo')} hint={t('ecommPortal.combos.photoHint')} fit={COMBO_FIT} />
      </Stack>
    </FormDialog>
  );
}
