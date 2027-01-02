import { Box, Chip, Stack } from '@mui/material';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { type Control, type Path, type UseFormSetValue, type UseFormWatch } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import type { ProductListingValues, VariantOptionValue } from './list-products.types';
import PackagingSection from './PackagingSection';
import VariantPhoneFigures from './VariantPhoneFigures';
import { skuSlotProps } from './variant-sku';
import { useTranslation } from '@duncit/app-settings';

interface VariantImagesProps {
  images: string[];
  onAdd: () => void;
  onRemove: (url: string) => void;
}

/** Per-variant image grid + picker trigger. Hoisted to module scope (S6478). */
function VariantImages({ images, onAdd, onRemove }: Readonly<VariantImagesProps>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      {images.length > 0 && (
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' } }}>
          {images.map((url) => (
            <Box key={url} sx={{ position: 'relative', borderRadius: `${radii.xs}px`, overflow: 'hidden', border: 1, borderColor: 'divider' }}>
              <Box component="img" src={url} alt={t('partners.listProductsPage.variant')} sx={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }} />
              <DuncitIconButton
                size="small"
                aria-label={t('partners.registerVenuePage.removeImage')}
                onClick={() => onRemove(url)}
                sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'common.black', color: 'common.white', opacity: 0.7, '&:hover': { bgcolor: 'common.black', opacity: 1 } }}
              >
                <CloseIcon fontSize="small" />
              </DuncitIconButton>
            </Box>
          ))}
        </Box>
      )}
      <DuncitButton variant="outlined" startIcon={<AddPhotoAlternateIcon />} onClick={onAdd}>
        {t('partners.listProductsPage.addVariantImage')}
      </DuncitButton>
    </Stack>
  );
}

const numberField = (control: Control<ProductListingValues>, name: Path<ProductListingValues>, label: string) => (
  <RhfTextField control={control} name={name} label={label} type="number" slotProps={{ htmlInput: { min: 0, step: 0.1, inputMode: 'decimal' } }} />
);

interface Props {
  control: Control<ProductListingValues>;
  index: number;
  watch: UseFormWatch<ProductListingValues>;
  setValue: UseFormSetValue<ProductListingValues>;
  onPickImage: (index: number) => void;
  onRemove: () => void;
  canRemove: boolean;
  /** The member apps' phone layout: figures two-up and the parcel folded away. */
  phone?: boolean;
}

/** All inputs for one variant — its own media, copy, dimensions, price and stock. */
export default function VariantFields({ control, index, watch, setValue, onPickImage, onRemove, canRemove, phone = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const nm = (fieldName: string) => `variants.${index}.${fieldName}` as Path<ProductListingValues>;
  const imagePath = `variants.${index}.image_urls` as Path<ProductListingValues>;
  const images = watch(imagePath) as string[];
  const optionValues = watch(`variants.${index}.option_values` as Path<ProductListingValues>) as VariantOptionValue[];
  const removeImage = (url: string) =>
    setValue(imagePath, images.filter((item) => item !== url), { shouldValidate: true });

  return (
    <Stack spacing={2}>
      {optionValues.length > 0 ? (
        <Stack direction="row" spacing={1} useFlexGap sx={{
          flexWrap: "wrap"
        }}>
          {optionValues.map((option) => (
            <Chip key={`${option.name}-${option.value}`} label={`${option.name}: ${option.value}`} size="small" color="primary" variant="outlined" />
          ))}
        </Stack>
      ) : (
        <RhfTextField control={control} name={nm('option_label')} label={t('partners.listProductsPage.variantNameEGDefault')} />
      )}
      {!phone && (
        <RhfTextField
          control={control}
          name={nm('sku')}
          label={t('partners.listProductsPage.variantSku')}
          hint={t('partners.listProductsPage.variantSkuHint')}
          slotProps={skuSlotProps(index)}
          sx={{ maxWidth: 320 }}
        />
      )}
      <VariantImages images={images} onAdd={() => onPickImage(index)} onRemove={removeImage} />
      <RhfTextField
        control={control}
        name={nm('description')}
        label={t('shell.common.description')}
        multiline
        minRows={3}
        hint={t('partners.listProductsPage.variantDescriptionHint')}
      />
      {phone ? (
        <VariantPhoneFigures control={control} index={index} setValue={setValue} />
      ) : (
        <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            {numberField(control, nm('unit_cost'), t('partners.listProductsPage.priceRupees'))}
            {numberField(control, nm('mrp'), t('partners.listProductsPage.mrp'))}
            {numberField(control, nm('inventory_count'), t('partners.listProductsPage.stock'))}
          </Stack>
          <PackagingSection
            control={control}
            setValue={setValue}
            prefix={`variants.${index}.`}
            productFields={false}
            note={t('partners.listProductsPage.variantParcelHint')}
          />
        </>
      )}
      <DuncitButton
        color="error"
        size={phone ? 'medium' : 'small'}
        variant={phone ? 'outlined' : undefined}
        fullWidth={phone}
        startIcon={<DeleteOutlineIcon />}
        onClick={onRemove}
        disabled={!canRemove}
        sx={{ alignSelf: phone ? 'stretch' : 'flex-start' }}
      >
        {t('partners.listProductsPage.removeVariant')}
      </DuncitButton>
    </Stack>
  );
}
