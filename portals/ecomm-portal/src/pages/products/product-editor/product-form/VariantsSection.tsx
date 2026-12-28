import { useFieldArray, useWatch } from 'react-hook-form';
import { Divider, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import VariantGrid, { axesFrom, missingVariants, optionNameOf, type Axis } from './variant-grid';
import VariantRow from './VariantRow';
import { blankVariant, MAX_VARIANTS, type ProductControl, type ProductSetValue } from './product.types';

/**
 * Optional: the versions a shopper picks between (sizes, flavours, pack
 * counts). Colours and sizes build their pairings in one go; what they differ
 * by is named once, and each row then prices itself.
 */
export default function VariantsSection({ control, setValue }: Readonly<{ control: ProductControl; setValue: ProductSetValue }>) {
  const { t } = useTranslation();
  const { fields, append, remove, move } = useFieldArray({ control, name: 'variants' });
  const [option, variants, price, mrp] = useWatch({ control, name: ['variant_option', 'variants', 'price', 'mrp'] });
  const axes = axesFrom(option, variants);
  const build = (wanted: Axis[]) => {
    // The rows first: once named, the grid opens afresh on what they hold.
    append(missingVariants(wanted, variants, { price, mrp }), { shouldFocus: false });
    setValue('variant_option', optionNameOf(wanted), { shouldDirty: true, shouldValidate: true });
  };
  return (
    <SectionCard title={t('ecommPortal.productEditor.variants')} subtitle={t('ecommPortal.productEditor.variantsHint')}>
      <Stack spacing={1.5} data-testid="product-section-variants">
        <VariantGrid key={optionNameOf(axes)} axes={axes} onBuild={build} />
        <Divider />
        {fields.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="product-no-variants">
            {t('ecommPortal.productEditor.noVariants')}
          </Typography>
        ) : (
          <RhfTextField
            control={control}
            name="variant_option"
            label={t('ecommPortal.productEditor.variesBy')}
            hint={t('ecommPortal.productEditor.variesByHint')}
            data-testid="product-variant-option"
          />
        )}
        {fields.map((field, index) => (
          <VariantRow
            key={field.id}
            control={control}
            setValue={setValue}
            index={index}
            isFirst={index === 0}
            isLast={index === fields.length - 1}
            onMoveUp={() => move(index, index - 1)}
            onMoveDown={() => move(index, index + 1)}
            onRemove={() => remove(index)}
          />
        ))}
        <DuncitButton
          startIcon={<AddIcon />}
          onClick={() => append(blankVariant())}
          disabled={fields.length >= MAX_VARIANTS}
          sx={{ alignSelf: 'flex-start' }}
          data-testid="product-add-variant"
        >
          {t('ecommPortal.productEditor.addVariant')}
        </DuncitButton>
      </Stack>
    </SectionCard>
  );
}
